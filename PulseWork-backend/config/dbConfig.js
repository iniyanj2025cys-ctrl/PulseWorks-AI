
const mongoose = require("mongoose");
const logger = require("./logger");

let listening = false;

const connectDB = async () => {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        const error = new Error(
            "MONGO_URI is missing. Add it to your environment variables."
        );

        logger.error(error.message);
        throw error;
    }

    // Register MongoDB lifecycle listeners only once.
    if (!listening) {
        listening = true;

        mongoose.connection.on("disconnected", () => {
            logger.warn("MongoDB disconnected");
        });

        mongoose.connection.on("reconnected", () => {
            logger.info("MongoDB reconnected");
        });

        mongoose.connection.on("error", (err) => {
            logger.error("MongoDB connection error", { err });
        });
    }

    try {
        const started = Date.now();

        const conn = await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 15000,
        });

        logger.info("MongoDB connected", {
            database: conn.connection.db.databaseName,
            host: conn.connection.host,
            durationMs: Date.now() - started,
        });

        return conn;
    } catch (error) {
        logger.error("Error connecting to MongoDB", {
            err: error,
        });

        // Pass the failure to server.js.
        // Do not shut down Winston here.
        throw error;
    }
};

module.exports = connectDB;