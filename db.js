const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = async () => {
    try {
        const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/qr_project';
        await mongoose.connect(uri);
        console.log("MongoDB Database connected.");
    } catch (err) {
        console.error("Failed to connect to MongoDB:", err);
        process.exit(1);
    }
};

const albumSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    password_hash: { type: String, default: null },
    createdAt: { type: Date, default: Date.now }
});

const imageSchema = new mongoose.Schema({
    album_id: { type: String, required: true, ref: 'Album' },
    filename: { type: String, required: true },
    original_name: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const Album = mongoose.models.Album || mongoose.model('Album', albumSchema);
const Image = mongoose.models.Image || mongoose.model('Image', imageSchema);

module.exports = { connectDB, Album, Image };
