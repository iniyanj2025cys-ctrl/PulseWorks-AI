const File = require("../model/file");
const cloudinary = require("../config/cloudinaryConfig");
const logger = require("../config/logger");
const { Readable } = require("stream");

// Upload file to Cloudinary using stream
const uploadToCloudinary = (buffer, options) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            options,
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result);
            }
        );

        Readable.from(buffer).pipe(stream);
    });
};

// Upload file and save details in MongoDB
const uploadFile = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please select a file"
            });
        }

        const result = await uploadToCloudinary(
            req.file.buffer,
            {
                resource_type: "auto",
                folder: "pulseworks-uploads"
            }
        );

        const fileData = new File({
            filename: result.public_id,
            originalName: req.file.originalname,
            url: result.secure_url,
            publicId: result.public_id,
            size: req.file.size,
            mimetype: req.file.mimetype
        });

        await fileData.save();

        logger.auditReq(req, "file_uploaded", { fileId: String(fileData._id), sizeBytes: req.file.size, mimetype: req.file.mimetype });

        res.status(201).json({
            message: "File uploaded successfully",
            file: fileData
        });

    } catch (error) {
        logger.forReq(req).error("File upload failed", { err: error });

        res.status(500).json({
            message: error.message
        });
    }
};

module.exports = {
    uploadFile
};
