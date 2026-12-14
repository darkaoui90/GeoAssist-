require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
    res.json({
        message: "GeoAssist API is running"
    });
});

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/secteurs", require("./routes/secteurRoutes"));
app.use("/api/sites", require("./routes/siteRoutes"));
app.use("/api/interventions", require("./routes/interventionRoutes"));
app.use("/api/techniciens", require("./routes/technicienRoutes"));
app.use("/api/statistiques", require("./routes/statistiqueRoutes"));

// Error handling middleware
app.use((err, req, res, next) => {
    if (
        err.name === "ValidationError" ||
        err.name === "CastError" ||
        err.type === "entity.parse.failed"
    ) {
        return res.status(400).json({
            message: "Invalid request data"
        });
    }

    if (err.statusCode) {
        return res.status(err.statusCode).json({
            message: err.message
        });
    }

    if (err.code === 11000) {
        return res.status(409).json({
            message: "Resource conflict"
        });
    }

    console.error(err);

    res.status(500).json({
        message: "Internal server error"
    });
});


const startServer = async () => {
    try {
        await connectDB();

        await Promise.all([
            require("./models/User").init(),
            require("./models/Secteur").init(),
            require("./models/Site").init(),
            require("./models/Intervention").init()
        ]);

        console.log("All models initialized");

        app.listen(process.env.PORT, () => {
            console.log("Server running on port " + process.env.PORT);
        });

    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
};

if (require.main === module) {
    startServer();
}

module.exports = app;
