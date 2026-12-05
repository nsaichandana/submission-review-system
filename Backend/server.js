require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(express.json()); // Allows Express to read JSON bodies from frontend requests
const cors = require('cors');
app.use(cors());
// 1. Connect to MongoDB Atlas
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas (my_db)'))
  .catch((err) => console.error('❌ MongoDB connection error:', err));

// 2. Define a Schema & Model (Maps to your 'users' collection)
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  role: { type: String, default: 'student' }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

// 3. Test Route: Create a user (POST)
app.post('/api/users', async (req, res) => {
  try {
    const user = await User.create(req.body);
    res.status(201).json(user);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 4. Test Route: Get all users (GET)
app.get('/api/users', async (req, res) => {
  const users = await User.find();
  res.json(users);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
