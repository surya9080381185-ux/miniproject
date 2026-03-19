const express = require('express');
const multer = require('multer');
const qrcode = require('qrcode');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');
const bcrypt = require('bcryptjs');
require('dotenv').config();
const { connectDB, Album, Image } = require('./db');

const app = express();
app.set('trust proxy', true); // Add this line!
const PORT = process.env.PORT || 3000;

// Enable CORS
app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use(express.static('public'));

const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Configure Multer for Cloudinary image storage
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'qr_albums',
        allowed_formats: ['jpg', 'png', 'jpeg', 'gif', 'webp'],
    },
});

// File filter to accept only images
const fileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
        return cb(null, true);
    } else {
        cb(new Error('Only images are allowed (jpeg, jpg, png, gif, webp)!'));
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Serve uploaded images specifically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const os = require('os');

// ... existing imports ...

// Helper function to get local IP address
function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            // Skip over non-IPv4 and internal (i.e. 127.0.0.1) addresses
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}

// ... existing code ...

// Upload endpoint
// Upload endpoint
app.post('/upload', upload.array('images', 10), async (req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'Please upload at least one image file.' });
        }

        const password = req.body.password; // Get optional password

        // Generate unique album ID
        const albumId = uuidv4();

        // Handle Password Protection
        let hashedPassword = null;
        if (password) {
            const salt = await bcrypt.genSalt(10);
            hashedPassword = await bcrypt.hash(password, salt);
        }

        // Insert Album into DB
        await Album.create({ _id: albumId, password_hash: hashedPassword });

        // Insert Cloudinary Image URLs into DB
        for (const file of req.files) {
            // Cloudinary returns the full URL in file.path
            const imageUrl = file.path; 
            await Image.create({ album_id: albumId, filename: imageUrl, original_name: file.originalname });
        }

        // Construct public URL for the view page
        const protocol = req.protocol;
        const host = req.get('host');
        const viewUrl = `${protocol}://${host}/view.html?id=${albumId}`;

        // Generate QR Code pointing to the view URL
        const qrCodeDataUrl = await qrcode.toDataURL(viewUrl);

        res.json({
            success: true,
            viewUrl: viewUrl,
            qrCode: qrCodeDataUrl
        });

    } catch (error) {
        console.error('Error processing upload:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get Album Images Endpoint
app.get('/api/album/:id', async (req, res) => {
    const albumId = req.params.id;
    const providedPassword = req.query.password;

    try {
        const album = await Album.findById(albumId);
        
        if (!album) {
            return res.status(404).json({ error: 'Album not found' });
        }
        
        if (album.password_hash) {
            if (!providedPassword) {
                return res.status(403).json({ locked: true, error: 'Password required' });
            }
            const isMatch = await bcrypt.compare(providedPassword, album.password_hash);
            if (!isMatch) {
                return res.status(401).json({ locked: true, error: 'Incorrect password' });
            }
        }
        
        const imageRows = await Image.find({ album_id: albumId }).sort({ createdAt: 1 });
        
        const imageUrls = imageRows.map(row => {
            // Check if it's a new Cloudinary URL or an old local legacy file
            return row.filename.startsWith('http') ? row.filename : `/uploads/${albumId}/${row.filename}`;
        });
        res.json({ images: imageUrls });
        
    } catch (err) {
        console.error('Error fetching album:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Text/URL Generation Endpoint

app.post('/generate', async (req, res) => {
    try {
        const { text } = req.body;

        if (!text) {
            return res.status(400).json({ error: 'Please enter text or URL.' });
        }

        // Generate QR Code directly from text
        const qrCodeDataUrl = await qrcode.toDataURL(text);

        res.json({
            success: true,
            qrCode: qrCodeDataUrl
        });

    } catch (error) {
        console.error('Error generating QR:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: err.message });
    } else if (err) {
        return res.status(400).json({ error: err.message });
    }
    next();
});

app.listen(PORT, async () => {
    // Initialize Database
    try {
        await connectDB();
    } catch (err) {
        console.error("Failed to initialize database:", err);
    }
    console.log(`Server running on:`);
    console.log(`- Local:   http://localhost:${PORT}`);
    console.log(`- Network: http://${getLocalIp()}:${PORT}`);
});

