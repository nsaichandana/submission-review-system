# Submission Review Management System (Tech Blog & Article Publishing Portal)

## 1. Project Overview
A full-stack, role-based editorial workflow system where **Contributors (Writers)** submit tech article drafts and **Reviewers (Editors)** approve or reject them. The system enforces JWT authentication, strict role-based access control (RBAC), persistent storage in MongoDB Atlas, and a hard business rule limiting contributors to a **maximum of 2 resubmissions per rejected entry**.

## 2. Tech Stack Used
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (Hash-based routing & RBAC guards)
- **Backend:** Node.js, Express.js
- **Database:** MongoDB Atlas (Mongoose ODM)
- **Authentication & Security:** JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `dotenv`, `cors`

## 3. User Roles and Permissions

| Role | Permissions |
| :--- | :--- |
| **CONTRIBUTOR** | Register/Login, submit new articles (`PENDING`), view own submissions, edit & resubmit `REJECTED` articles up to 2 times. |
| **REVIEWER** | Register/Login, view all submitted articles across all contributors, `APPROVE` or `REJECT` `PENDING` submissions. |

## 4. API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new `CONTRIBUTOR` or `REVIEWER` |
| `POST` | `/api/auth/login` | Public | Authenticate user and return signed JWT & role |
| `POST` | `/api/submissions` | `CONTRIBUTOR` | Submit a new article draft (`status: PENDING`, `resubmissionCount: 0`) |
| `GET` | `/api/submissions/my` | `CONTRIBUTOR` | Fetch all submissions belonging to the logged-in contributor |
| `PUT` | `/api/submissions/:id/resubmit` | `CONTRIBUTOR` | Resubmit a `REJECTED` entry (enforces `resubmissionCount < 2` and resets status to `PENDING`) |
| `GET` | `/api/submissions` | `REVIEWER` | Fetch all submissions across all contributors |
| `PATCH` | `/api/submissions/:id/review` | `REVIEWER` | Update a `PENDING` submission's status to `APPROVED` or `REJECTED` |

## 5. Database Schema / Collections
- **`users` Collection:** `name` (String), `email` (String, unique), `password` (String, bcrypt-hashed), `role` (`CONTRIBUTOR` | `REVIEWER`), `timestamps`
- **`submissions` Collection:** `contributorId` (ObjectId ref `User`), `contributorName` (String), `title` (String), `category` (String), `content` (String), `status` (`PENDING` | `APPROVED` | `REJECTED`), `resubmissionCount` (Number, default `0`, max `2`), `timestamps`

## 6. Steps to Run the Project Locally
1. Clone the repository:
   ```bash
   git clone https://github.com/nsaichandana/submission-review-system.git
   cd submission-review-system
   ```
2. Install backend dependencies and configure environment variables:
   ```bash
   cd Backend
   npm install
   ```
   Create a `.env` file inside `Backend/` with:
   ```env
   PORT=5000
   MONGO_URI=<your_mongodb_atlas_connection_string>
   JWT_SECRET=<your_jwt_secret>
   ```
3. Start the backend server:
   ```bash
   npm start
   ```
4. Open `Frontend/index.html` in a browser (e.g., via VS Code Live Server).

## 7. Live Deployment Links
- **Live Frontend URL:** https://submission-review-sy-git-a1658f-nsaichandana2006-6268s-projects.vercel.app/
- **Live Backend URL:** https://submission-review-system-4lh1.onrender.com/
