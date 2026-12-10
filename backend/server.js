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
app.use("/api/auth", require("./routes/authRoutes"));

app.use((err, req, res, next) => {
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

startServer();