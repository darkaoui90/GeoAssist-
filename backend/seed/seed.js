require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/User");
const Secteur = require("../models/Secteur");
const Site = require("../models/Site");
const Intervention = require("../models/Intervention");
const { geography, pointFor, demoId } = require("./nadorData");
const withSiteTransaction = require("../services/siteTransaction");

// Insert missing demo records only. Never reset existing data or timestamps.
const insertMissing = async (Model, filter, data, session = null) => {
    const now = new Date();
    await Model.updateOne(filter, {
        $setOnInsert: { createdAt: now, updatedAt: now, ...data }
    }, { upsert: true, timestamps: false, runValidators: true, session });
};

const seed = async () => {
    try {
        await connectDB();
        await Promise.all([User.init(), Secteur.init(), Site.init(), Intervention.init()]);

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
                role: "technicien",
                location: pointFor(geography.features[6]),
                positionUpdatedAt: new Date()
            },
            {
                name: "Technicien 2",
                email: "tech2@geoassist.ma",
                role: "technicien",
                location: pointFor(geography.features[2]),
                positionUpdatedAt: new Date()
            }
        ];

        for (const user of users) {
            await insertMissing(User,
                { email: user.email },
                { ...user, password }
            );
        }

        for (const feature of geography.features) {
            await insertMissing(Secteur,
                { code: feature.properties.code },
                { code: feature.properties.code, label: feature.properties.name_fr }
            );
        }

        const clients = await User.find({ role: "client", email: { $in: [
            "client1@geoassist.ma", "client2@geoassist.ma"
        ] } }).sort({ email: 1 });
        const technicians = await User.find({ role: "technicien", email: { $in: [
            "tech1@geoassist.ma", "tech2@geoassist.ma"
        ] } }).sort({ email: 1 });
        if (clients.length !== 2 || technicians.length !== 2) {
            throw new Error("Demo account roles differ from the expected roles; existing accounts were preserved");
        }

        const demoFeatures = [0, 1, 2, 6, 9, 12].map(index => geography.features[index]);
        for (let index = 0; index < demoFeatures.length; index++) {
            const feature = demoFeatures[index];
            const secteur = await Secteur.findOne({ code: feature.properties.code });
            if (!secteur.active) {
                console.log(`Skipping new demo site in inactive sector ${secteur.code}`);
                continue;
            }
            await insertMissing(Site, { _id: demoId(101 + index) }, {
                name: `Site démo - ${feature.properties.name_fr}`,
                address: `${feature.properties.name_fr}, Nador (adresse fictive)`,
                client: clients[index % 2]._id,
                secteur: secteur._id,
                location: pointFor(feature)
            });
        }

        const statuses = [
            "a_prendre_en_charge", "a_prendre_en_charge", "a_prendre_en_charge", "a_prendre_en_charge",
            "affectee", "en_cours", "terminee", "terminee", "terminee", "terminee"
        ];
        for (let index = 0; index < statuses.length; index++) {
            const id = demoId(201 + index);
            if (await Intervention.exists({ _id: id })) continue;
            const site = await Site.findById(demoId(101 + index % demoFeatures.length));
            if (!site) continue;
            await withSiteTransaction(site._id, site.client, async (site, session) => {
                if (await Intervention.exists({ _id: id }).session(session)) return;
                const secteur = await Secteur.findById(site.secteur).session(session);
                if (!secteur?.active) return;

                // These are demonstration fixtures, not a new assignment/status API.
                const status = statuses[index];
                const technician = status === "a_prendre_en_charge" ? null : technicians[index % 2]._id;
                if (["affectee", "en_cours"].includes(status) && await Intervention.exists({
                    technician, status: { $in: ["affectee", "en_cours"] }
                }).session(session)) {
                    console.log("Skipping new active demo mission: technician already has an active mission");
                    return;
                }
                const createdAt = new Date(Date.now() - (10 - index) * 86400000);
                const history = [{ status: "a_prendre_en_charge", actor: site.client, date: createdAt }];
                if (technician) history.push({ status: "affectee", actor: technician, date: new Date(+createdAt + 600000) });
                if (["en_cours", "terminee"].includes(status)) {
                    history.push({ status: "en_cours", actor: technician, date: new Date(+createdAt + 1200000) });
                }
                const closedAt = status === "terminee" ? new Date(+createdAt + 3600000) : null;
                if (closedAt) history.push({ status: "terminee", actor: technician, date: closedAt });

                await insertMissing(Intervention, { _id: id }, {
                    title: `Démo Nador ${index + 1} - panne équipement`,
                    description: `Signalement fictif sur ${site.name}.`,
                    client: site.client, site: site._id, secteur: site.secteur,
                    location: site.location.toObject(), technician, status, history, closedAt,
                    createdAt, updatedAt: history[history.length - 1].date
                }, session);
            });
        }

        console.log("Nador seed completed: missing demo records inserted; existing records preserved");
        console.log("Legacy sectors/sites/interventions are not deleted or relocated by this seed");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seed();
