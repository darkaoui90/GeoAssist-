const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path");
const mongoose = require("mongoose");
const { startMongo } = require("../tests/helpers/mongo");
const run = promisify(execFile);
const collectionNames = process.argv.length > 2 ? process.argv.slice(2) : ["phase1"];

process.env.JWT_SECRET = "phase1-postman-isolated-tests-only-secret";
const app = require("../server");

const main = async () => {
    let mongo, server;
    try {
        mongo = await startMongo();
        process.env.MONGO_URI = mongo.uri;
        await mongoose.connect(mongo.uri);
        await Promise.all(["User", "Secteur", "Site", "Intervention"].map(name => require(`../models/${name}`).init()));
        await run(process.execPath, ["seed/seed.js"], {
            cwd: path.join(__dirname, ".."), env: process.env, windowsHide: true
        });
        if (collectionNames.includes("phase2") || collectionNames.includes("phase3")) {
            // An unassigned account lets search be tested without resetting seed missions.
            // This account exists only in this script's temporary test database.
            const User = require("../models/User");
            const demo = await User.findOne({ email: "tech1@geoassist.ma" }).select("+password");
            if (collectionNames.includes("phase2")) {
                await User.create({ name: "Nador search test", email: "search@geoassist.test",
                    password: demo.password, role: "technicien" });
            }
            if (collectionNames.includes("phase3")) {
                await User.create({ name: "Nador lifecycle test", email: "lifecycle@geoassist.test",
                    password: demo.password, role: "technicien" });
            }
        }
        server = app.listen(0, "127.0.0.1");
        await new Promise(resolve => server.once("listening", resolve));
        const baseUrl = `http://127.0.0.1:${server.address().port}`;
        for (const name of collectionNames) {
            if (!["phase1", "phase2", "phase3", "phase4"].includes(name)) throw new Error("Unknown test collection");
            const result = await run(process.env.POSTMAN_PATH || "postman", [
                "collection", "run", path.join(__dirname, "../../postman/collections", name),
                "--env-var", `baseUrl=${baseUrl}`, "--no-report-events", "--timeout", "60000"
            ], { windowsHide: true, timeout: 90000, maxBuffer: 1024 * 1024 });
            console.log(result.stdout);
            if (result.stderr) console.error(result.stderr);
        }
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await mongoose.disconnect();
        if (mongo) await mongo.stop();
    }
};

main().catch(error => {
    console.error(error.stdout || error.message);
    if (error.stderr) console.error(error.stderr);
    process.exitCode = 1;
});
