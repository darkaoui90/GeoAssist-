const { spawn } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { setTimeout: delay } = require("node:timers/promises");
const { MongoClient } = require("mongoose").mongo;

const freePort = async () => {
    const server = net.createServer();
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    await new Promise(resolve => server.close(resolve));
    return port;
};

// Run a separate real MongoDB, never the database from backend/.env.
const startMongo = async (replicaSet = true) => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "geoassist-test-"));
    const port = await freePort();
    const binary = process.env.MONGOD_PATH || "mongod";
    const args = ["--dbpath", directory, "--port", String(port), "--bind_ip", "127.0.0.1"];
    if (replicaSet) args.push("--replSet", "geoassistTest");
    const child = spawn(binary, args, { windowsHide: true, stdio: "ignore" });
    let launchError;
    child.on("error", error => { launchError = error; });
    const stop = async () => {
        if (child.exitCode === null && child.pid) {
            const exited = new Promise(resolve => child.once("exit", resolve));
            child.kill();
            await exited;
        }
        // Only remove the directory created for this test.
        if (path.dirname(directory) !== os.tmpdir() || !path.basename(directory).startsWith("geoassist-test-")) {
            throw new Error("Unexpected MongoDB test directory");
        }
        await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    };
    const directUri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
    try {
        let client;
        for (let attempt = 0; attempt < 100; attempt++) {
            if (launchError) throw launchError;
            if (child.exitCode !== null) throw new Error(`mongod exited: ${child.exitCode}`);
            try {
                client = new MongoClient(directUri, { serverSelectionTimeoutMS: 300 });
                await client.connect();
                break;
            } catch (error) {
                await client.close();
                client = null;
                await delay(100);
            }
        }
        if (!client) throw new Error("Test MongoDB did not start");
        try {
            if (replicaSet) {
                await client.db("admin").command({ replSetInitiate: {
                    _id: "geoassistTest", members: [{ _id: 0, host: `127.0.0.1:${port}` }]
                } });
                let ready = false;
                for (let attempt = 0; attempt < 100; attempt++) {
                    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) {
                        ready = true;
                        break;
                    }
                    await delay(100);
                }
                if (!ready) throw new Error("Test replica set did not elect a primary");
            }
        } finally {
            await client.close();
        }
        return {
            uri: `mongodb://127.0.0.1:${port}/geoassist_test${replicaSet ? "?replicaSet=geoassistTest" : ""}`,
            stop
        };
    } catch (error) {
        await stop();
        throw error;
    }
};

module.exports = { startMongo };
