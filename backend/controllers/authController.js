const authService = require("../services/authService");

const login = async (req, res, next) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const result = await authService.login(email, password);

        if (!result) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        res.status(200).json(result);

    } catch (error) {
        next(error);
    }
};

const me = (req, res) => {
    res.json(req.user);
};

module.exports = { login, me };