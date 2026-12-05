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

// 2. User Schema with Roles (CONTRIBUTOR or REVIEWER)
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['CONTRIBUTOR', 'REVIEWER'], default: 'CONTRIBUTOR' }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

// 3. JWT Verification & Role-Based Middleware
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }
  try {
    const token = authHeader.split(' ')[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ message: 'Invalid or expired token.' });
  }
};

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) {
    return res.status(403).json({ message: `Access denied. ${role} role required.` });
  }
  next();
};

// 4. Register Route
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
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

// 5. Login Route (Returns JWT & Role)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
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

// 6. Protected Test Route to Verify JWT & Role
app.get('/api/auth/me', verifyToken, (req, res) => {
  res.json({ message: 'Authenticated!', user: req.user });
});
// 7. Submission Schema
const submissionSchema = new mongoose.Schema({
  title: { type: String, required: true },
  content: { type: String, required: true },
  contributorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  contributorName: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  resubmissionCount: { type: Number, default: 0, max: 2 },
  reviewerFeedback: { type: String, default: '' }
}, { timestamps: true });

const Submission = mongoose.model('Submission', submissionSchema);

// 8. Submit Entry (CONTRIBUTOR only)
app.post('/api/submissions', verifyToken, requireRole('CONTRIBUTOR'), async (req, res) => {
  try {
    const { title, content } = req.body;
    const submission = await Submission.create({
      title,
      content,
      contributorId: req.user.userId,
      contributorName: req.user.name
    });
    res.status(201).json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 9. Get Submissions (Role-filtered: Contributor sees own; Reviewer sees all)
app.get('/api/submissions', verifyToken, async (req, res) => {
  try {
    const filter = req.user.role === 'REVIEWER' ? {} : { contributorId: req.user.userId };
    const submissions = await Submission.find(filter).sort({ createdAt: -1 });
    res.json(submissions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Approve or Reject Submission (REVIEWER only)
app.put('/api/submissions/:id/review', verifyToken, requireRole('REVIEWER'), async (req, res) => {
  try {
    const { status, reviewerFeedback } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ message: 'Status must be APPROVED or REJECTED.' });
    }
    const submission = await Submission.findByIdAndUpdate(
      req.params.id,
      { status, reviewerFeedback: reviewerFeedback || '' },
      { new: true }
    );
    if (!submission) return res.status(404).json({ message: 'Submission not found.' });
    res.json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 11. Resubmit Entry (CONTRIBUTOR only — STRICT MAX 2 RESUBMISSIONS RULE)
app.put('/api/submissions/:id/resubmit', verifyToken, requireRole('CONTRIBUTOR'), async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ message: 'Submission not found.' });

    if (submission.contributorId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'You can only resubmit your own entries.' });
    }
    if (submission.status !== 'REJECTED') {
      return res.status(400).json({ message: 'Only REJECTED entries can be resubmitted.' });
    }
    if (submission.resubmissionCount >= 2) {
      return res.status(400).json({ message: 'Maximum limit of 2 resubmissions reached. Further attempts are rejected.' });
    }

    submission.content = req.body.content || submission.content;
    submission.resubmissionCount += 1;
    submission.status = 'PENDING';
    await submission.save();

    res.json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.send('Submission Review Management System API is running!');
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
