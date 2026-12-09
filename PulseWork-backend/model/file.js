const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
    {
        filename: {
            type: String,
            required: true,
        },

        originalName: {
            type: String,
            required: true,
        },

        url: {
            type: String,
            required: true,
        },

        publicId: {
            type: String,
            required: true,
        },

        size: {
            type: Number,
        },

        mimetype: {
            type: String,
        },
    },
    {
        timestamps: true,
    },
);

module.exports = mongoose.model("File", fileSchema);