require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());
app.use(cors());

// 1. Connect to MongoDB Atlas
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas (my_db)'))
  .catch((err) => console.error('❌ MongoDB connection error:', err));

// 2. Users Collection Schema
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['CONTRIBUTOR', 'REVIEWER'], default: 'CONTRIBUTOR' }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

// 3. Submissions (Articles) Collection Schema
const submissionSchema = new mongoose.Schema({
  contributorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  contributorName: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  content: { type: String, required: true, trim: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  resubmissionCount: { type: Number, default: 0, max: 2 }
}, { timestamps: true });

const Submission = mongoose.model('Submission', submissionSchema);

// 4. JWT & RBAC Middleware
const verifyJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized: No token provided.' });
  }
  try {
    const token = authHeader.split(' ')[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ message: 'Unauthorized: Invalid or expired token.' });
  }
};

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) {
    return res.status(403).json({ message: `Forbidden: ${role} role required.` });
  }
  next();
};

// 5. Auth Routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const name = req.body.name ? req.body.name.trim() : '';
    const email = req.body.email ? req.body.email.trim().toLowerCase() : '';
    const password = req.body.password || '';
    const role = req.body.role;

    if (!name || !email || !password.trim()) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'Email already registered.' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: role === 'REVIEWER' ? 'REVIEWER' : 'CONTRIBUTOR'
    });

    res.status(201).json({ message: 'User registered successfully', userId: user._id, role: user.role });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = req.body.email ? req.body.email.trim().toLowerCase() : '';
    const password = req.body.password || '';

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid email or password.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid email or password.' });

    const token = jwt.sign(
      { userId: user._id, role: user.role, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({ token, role: user.role, name: user.name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Contributor Routes
app.post('/api/submissions', verifyJWT, requireRole('CONTRIBUTOR'), async (req, res) => {
  try {
    const title = req.body.title ? req.body.title.trim() : '';
    const category = req.body.category ? req.body.category.trim() : '';
    const content = req.body.content ? req.body.content.trim() : '';

    if (!title || !category || !content) {
      return res.status(400).json({ message: 'Title, category, and content are required.' });
    }

    const submission = await Submission.create({
      contributorId: req.user.userId,
      contributorName: req.user.name,
      title,
      category,
      content,
      status: 'PENDING',
      resubmissionCount: 0
    });
    res.status(201).json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/submissions/my', verifyJWT, requireRole('CONTRIBUTOR'), async (req, res) => {
  try {
    const submissions = await Submission.find({ contributorId: req.user.userId }).sort({ createdAt: -1 });
    res.json(submissions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/submissions/:id/resubmit', verifyJWT, requireRole('CONTRIBUTOR'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid submission ID format.' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ message: 'Submission not found.' });

    if (submission.contributorId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Forbidden: You can only resubmit your own entries.' });
    }
    if (submission.status !== 'REJECTED') {
      return res.status(400).json({ message: 'Only REJECTED entries can be resubmitted.' });
    }
    if (submission.resubmissionCount >= 2) {
      return res.status(400).json({ message: 'Maximum resubmission limit of 2 reached' });
    }

    const newTitle = req.body.title !== undefined ? req.body.title.trim() : submission.title;
    const newCategory = req.body.category !== undefined ? req.body.category.trim() : submission.category;
    const newContent = req.body.content !== undefined ? req.body.content.trim() : submission.content;

    if (!newTitle || !newCategory || !newContent) {
      return res.status(400).json({ message: 'Title, category, and content cannot be empty.' });
    }

    submission.title = newTitle;
    submission.category = newCategory;
    submission.content = newContent;
    submission.resubmissionCount = submission.resubmissionCount + 1;
    submission.status = 'PENDING';
    await submission.save();

    res.json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 7. Reviewer Routes
app.get('/api/submissions', verifyJWT, requireRole('REVIEWER'), async (req, res) => {
  try {
    const submissions = await Submission.find().sort({ createdAt: -1 });
    res.json(submissions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/submissions/:id/review', verifyJWT, requireRole('REVIEWER'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid submission ID format.' });
    }

    const { status } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ message: 'Status must be APPROVED or REJECTED.' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ message: 'Submission not found.' });
    if (submission.status !== 'PENDING') {
      return res.status(400).json({ message: 'Only PENDING submissions can be reviewed.' });
    }

    submission.status = status;
    await submission.save();
    res.json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.send('Tech Blog & Article Submission Review API is running!');
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
