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

const insertDemoIntervention = async (data) => {
    if (await Intervention.exists({ _id: data.id })) return;
    const site = await Site.findById(data.siteId);
    if (!site) return;
    await withSiteTransaction(site._id, site.client, async (site, session) => {
        if (await Intervention.exists({ _id: data.id }).session(session)) return;
        const secteur = await Secteur.findById(site.secteur).session(session);
        if (!secteur?.active) return;
        const { status, technician, createdAt, resolutionMinutes = 60 } = data;
        if (["affectee", "en_cours"].includes(status) && await Intervention.exists({
            technician, status: { $in: ["affectee", "en_cours"] }
        }).session(session)) {
            console.log("Skipping new active demo mission: technician already has an active mission");
            return;
        }

        const history = [{ status: "a_prendre_en_charge", actor: site.client, date: createdAt }];
        if (technician) history.push({ status: "affectee", actor: technician, date: new Date(+createdAt + 600000) });
        if (["en_cours", "terminee"].includes(status)) {
            history.push({ status: "en_cours", actor: technician, date: new Date(+createdAt + 1200000) });
        }
        const closedAt = status === "terminee" ? new Date(+createdAt + resolutionMinutes * 60000) : null;
        if (closedAt) history.push({ status: "terminee", actor: technician, date: closedAt });
        const lastDate = history[history.length - 1].date;
        await insertMissing(Intervention, { _id: data.id }, {
            title: data.title, description: data.description,
            client: site.client, site: site._id, secteur: site.secteur,
            location: site.location.toObject(), technician, status, history, closedAt,
            notes: data.note ? [{ text: data.note, author: technician || site.client, date: lastDate }] : [],
            createdAt, updatedAt: lastDate
        }, session);
    });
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
        const siteNames = ["Station de pompage", "Atelier frigorifique", "Local électrique", "Agence de services", "Installation hydraulique", "Éclairage de promenade"];
        for (let index = 0; index < demoFeatures.length; index++) {
            const feature = demoFeatures[index];
            const secteur = await Secteur.findOne({ code: feature.properties.code });
            if (!secteur.active) {
                console.log(`Skipping new demo site in inactive sector ${secteur.code}`);
                continue;
            }
            await insertMissing(Site, { _id: demoId(101 + index) }, {
                name: `${siteNames[index]} - ${feature.properties.name_fr}`,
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
        const scenarios = [
            { title: "Fuite sur une pompe de relevage", description: "De l'eau s'accumule au pied de la pompe après sa mise en marche." },
            { title: "Chambre froide trop chaude", description: "La température reste trop élevée malgré le fonctionnement du compresseur." },
            { title: "Coupure électrique du local", description: "Une partie des prises du local technique n'est plus alimentée." },
            { title: "Climatisation arrêtée", description: "Le climatiseur de l'accueil ne démarre plus." },
            { title: "Pression d'eau insuffisante", description: "La pression du réseau intérieur baisse lors de l'ouverture des robinets." },
            { title: "Éclairage intermittent", description: "Plusieurs luminaires s'éteignent de manière intermittente." },
            { title: "Pompe bloquée", description: "La pompe émet un bruit inhabituel et ne refoule plus correctement." },
            { title: "Thermostat défectueux", description: "La régulation de température ne correspond plus à la consigne." },
            { title: "Disjoncteur déclenché", description: "Le circuit d'alimentation d'un équipement se coupe régulièrement." },
            { title: "Filtre de climatisation obstrué", description: "Le débit d'air à l'accueil est devenu insuffisant." }
        ];
        for (let index = 0; index < statuses.length; index++) {
            const status = statuses[index];
            let ageMinutes = (10 - index) * 24 * 60;
            // New active fixtures are recent; completed fixtures are older.
            if (status === "affectee") ageMinutes = 30;
            if (status === "en_cours") ageMinutes = 45;
            await insertDemoIntervention({
                id: demoId(201 + index), siteId: demoId(101 + index % demoFeatures.length),
                status, technician: status === "a_prendre_en_charge" ? null : technicians[index % 2]._id,
                createdAt: new Date(Date.now() - ageMinutes * 60000),
                title: scenarios[index].title, description: scenarios[index].description,
                note: status === "terminee" ? "Équipement contrôlé et remis en service (démonstration fictive)." : ""
            });
        }

        // Separate example: same client/sector, 30 and 90 minutes plus one open.
        const statsFeature = geography.features[7];
        const statsSector = await Secteur.findOne({ code: statsFeature.properties.code });
        if (statsSector.active) {
            await insertMissing(Site, { _id: demoId(107) }, {
                name: `Local de maintenance - ${statsFeature.properties.name_fr}`,
                address: `${statsFeature.properties.name_fr}, Nador (adresse fictive)`,
                client: clients[0]._id, secteur: statsSector._id, location: pointFor(statsFeature)
            });
            const day = new Date();
            day.setUTCDate(day.getUTCDate() - 2);
            day.setUTCHours(8, 0, 0, 0);
            const durations = [30, 90, null];
            for (let index = 0; index < durations.length; index++) {
                const minutes = durations[index];
                await insertDemoIntervention({
                    id: demoId(211 + index), siteId: demoId(107),
                    status: minutes === null ? "a_prendre_en_charge" : "terminee",
                    technician: minutes === null ? null : technicians[1]._id,
                    createdAt: new Date(+day + index * 2 * 3600000), resolutionMinutes: minutes,
                    title: ["Joint de pompe usé", "Pompe de circulation défaillante", "Tableau électrique à contrôler"][index],
                    description: "Exemple fictif de maintenance à Nador pour démontrer les statistiques par secteur.",
                    note: minutes === null ? "Contrôle demandé par le client." : "Réparation terminée et fonctionnement vérifié."
                });
            }
        }

        console.log("Nador seed completed: missing demo records inserted; existing records preserved");
        const counts = await Promise.all([User.countDocuments(), Secteur.countDocuments(), Site.countDocuments(), Intervention.countDocuments()]);
        console.log(`Current database: ${counts[0]} users, ${counts[1]} sectors, ${counts[2]} sites, ${counts[3]} interventions`);
        console.log("Fresh-demo statistics example in NDR-AREA-008: 3 total / 2 completed / 60 minutes");
        console.log("Legacy sectors/sites/interventions are not deleted or relocated by this seed");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seed();
