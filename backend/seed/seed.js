require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/User");
const Secteur = require("../models/Secteur");

const seed = async () => {
    try {
        await connectDB();

        const password = await bcrypt.hash("Demo123456!", 12);

        const users = [
            {
                name: "Client 1",
                email: "client1@geoassist.ma",
                role: "client"
            },
            {
                name: "Client 2",
                email: "client2@geoassist.ma",
                role: "client"
            },
            {
                name: "Technicien 1",
                email: "tech1@geoassist.ma",
                role: "technicien"
            },
            {
                name: "Technicien 2",
                email: "tech2@geoassist.ma",
                role: "technicien"
            }
        ];

        for (const user of users) {
            await User.updateOne(
                { email: user.email },
                { $setOnInsert: { ...user, password } },
                { upsert: true }
            );
        }

        const secteurs = [
            { code: "CASA", label: "Casablanca" },
            { code: "RAB", label: "Rabat" },
            { code: "TNG", label: "Tanger" }
        ];

        for (const secteur of secteurs) {
            await Secteur.updateOne(
                { code: secteur.code },
                { $setOnInsert: secteur },
                { upsert: true }
            );
        }

        console.log("Seed completed successfully");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seed();