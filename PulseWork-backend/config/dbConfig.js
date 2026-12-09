const mongoose = require("mongoose");
const logger = require("./logger");

// the connection string is read from uploads/.env  ->  MONGO_URI=mongodb+srv://user:password@cluster/dbname
// (it holds your database password, so it must never be written into the code or into the logs)

let listening = false;

const connectDB = async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) {
        logger.error("MONGO_URI is missing. Add it to uploads/.env (move the connection string you used before into it).");
        logger.shutdown(1);
        return false;
    }

    // connection life-cycle events: a dropped database shows up in the logs immediately
    if (!listening) {
        listening = true;
        mongoose.connection.on("disconnected", () => logger.warn("MongoDB disconnected"));
        mongoose.connection.on("reconnected", () => logger.info("MongoDB reconnected"));
        mongoose.connection.on("error", (err) => logger.error("MongoDB connection error", { err }));
    }

    try {
        const started = Date.now();
        const conn = await mongoose.connect(uri);
        logger.info("MongoDB connected", { database: conn.connection.db.databaseName, host: conn.connection.host, durationMs: Date.now() - started });
        return true;
    } catch (error) {
        logger.error("Error connecting to MongoDB", { err: error });
        logger.shutdown(1);
        return false;
    }
};

module.exports = connectDB;
