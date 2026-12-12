# 🚕 SquadRide — Find Your Squad. Share Your Ride. Reach Safely.

**SquadRide** is a peer-to-peer student commuting and safety platform designed to solve the last-mile transportation problem in college towns and tier-2/3 cities.

Instead of waiting endlessly for shared autos or paying extra for solo rides, students travelling along similar routes can connect, form instant **SquadRides**, and share their commute costs.

But SquadRide goes beyond transportation. With its integrated **Safe-Walk Relay**, students can share their journey status and use timed safety check-ins to notify trusted contacts if they fail to confirm their safe arrival.

> **Find Your Squad. Share Your Ride. Reach Safely.**

---

## 🚀 The Problem

For many college students, the most frustrating part of commuting isn't the long-distance journey — it's the last 2–4 kilometres between transport hubs and their PGs, hostels, or campuses.

Students frequently face:

- 🚶 Long walks through poorly lit or isolated roads.
- 🚕 Expensive solo auto rides for relatively short distances.
- ⏳ Unpredictable waiting times for shared autos to fill up.
- 👥 Difficulty finding other students travelling in the same direction.
- 🌙 Safety concerns when travelling or walking alone at night.

Existing ride-hailing platforms primarily connect passengers with drivers. SquadRide takes a different approach by connecting students with other students already travelling along similar routes.

---

## 💡 Our Solution

SquadRide creates a real-time peer-to-peer commuting network where verified students can discover nearby commuters, coordinate departures, and travel together.

### 1. 🚖 SquadRide — Instant Auto-Pool Squads

An intelligent matching system groups students based on:

- Destination sector or locality.
- Preferred departure time.
- Active commuting window.
- Available squad capacity.
- Route compatibility.

Students heading in similar directions within a 10-minute departure window can form an instant SquadRide and coordinate a shared auto journey.

**No driver onboarding required.** Students independently arrange their transportation.

### 2. 🛡️ Safe-Walk Relay

A safety-focused check-in system designed for students completing the final stretch of their journey.

- Start a safety check-in timer before beginning the walk.
- Share journey status with trusted contacts.
- Confirm arrival using a one-tap **Reached Safely** action.
- Trigger an overdue check-in alert if the timer expires.
- Allow trusted contacts to follow up when a check-in is missed.

The goal is to make students feel more connected and supported during their daily commute.

### 3. 👥 Live Squad Coordination

Once matched, students can coordinate their journey through:

- Live squad membership and status.
- Departure countdowns.
- Shared destination information.
- Squad chat and coordination.
- Individual arrival confirmations.

### 4. 🎓 Student Verification

A student-focused environment that prioritizes trust.

- College email or student ID verification.
- Verified student profiles.
- Trusted emergency contacts.
- Controlled access to active commuting squads.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| Intelligent Matching | Matches students travelling along similar routes. |
| 10-Minute Departure Window | Groups commuters with compatible departure times. |
| Destination Clustering | Organizes students by destination sector. |
| Student Verification | Helps establish a trusted student community. |
| Live Squad Status | Displays active members and journey status. |
| Squad Coordination | Helps students communicate before departure. |
| Safe-Walk Timer | Tracks expected arrival through timed check-ins. |
| Emergency Alerts | Notifies trusted contacts when a check-in is overdue. |
| One-Tap Arrival | Allows students to confirm they reached safely. |

---

## 🛠️ Tech Stack

SquadRide is built using a modern JavaScript-based full-stack architecture.

### Frontend
- **Vite** — Fast development environment and build tooling.
- **React.js** — Component-based user interface.
- **Tailwind CSS** — Responsive and utility-first styling.

### Backend
- **Node.js** — Server-side JavaScript runtime.
- **Express.js** — REST API and backend routing.

### Database
- **PostgreSQL** — Relational database for users, routes, squads, check-ins, and emergency contacts.

### Architecture Overview

```text
                  STUDENT
                     |
                     v
          React + Vite + Tailwind
                     |
                     v
             Node.js + Express
                     |
             +-------+--------+
             |                |
             v                v
        Matching Engine   Safety Engine
             |                |
             +-------+--------+
                     |
                     v
                 PostgreSQL
                     |
                     v
           Users, Routes, Squads,
           Check-ins & Contacts
```

---

## ⚙️ Getting Started

Follow these instructions to run SquadRide locally.

### Prerequisites

Make sure you have installed:

- Node.js (LTS recommended)
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/squadride.git

cd squadride
```

### 2. Frontend Setup

```bash
npm create vite@latest frontend -- --template react

cd frontend

npm install

npm install react-router-dom lucide-react

npm install tailwindcss @tailwindcss/vite
```

Configure Tailwind CSS using its Vite integration.

Start the frontend:

```bash
npm run dev
```

### 3. Backend Setup

Open another terminal from the project root:

```bash
mkdir backend

cd backend

npm init -y

npm install express pg dotenv cors

npm install -D nodemon
```

Create a `.env` file inside the backend directory:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/squadride
```

Add a development script to `package.json`:

```json
{
  "scripts": {
    "dev": "nodemon server.js",
    "start": "node server.js"
  }
}
```

Start the backend:

```bash
npm run dev
```

### 4. Database Setup

Create a PostgreSQL database:

```sql
CREATE DATABASE squadride;
```

Database tables and relationships will be initialized through the backend database setup.

---

## 📁 Project Structure

```text
squadride/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── database/
│   ├── utils/
│   ├── server.js
│   └── package.json
│
├── .gitignore
└── README.md
```

---

## 🧠 Core Logic

### 1. Intelligent Squad Matching Algorithm

The matching engine identifies compatible commuters using four primary parameters:

1. Destination compatibility.
2. Departure-time compatibility.
3. Squad capacity.
4. Route compatibility.

**Example:**

Suppose four verified students are leaving the same bus stand:

| Student | Destination | Departure |
|---|---|---|
| Student A | Sector 1 | 6:00 PM |
| Student B | Sector 1 | 6:04 PM |
| Student C | Sector 1 | 6:08 PM |
| Student D | Sector 3 | 6:02 PM |

Students A, B, and C can be grouped into one SquadRide, provided the squad capacity and route compatibility requirements are satisfied.

Student D is placed in a different matching group.

### 2. Safe-Walk Relay Logic

The safety system follows a simple workflow:

1. Student starts a check-in session.
2. A countdown timer begins.
3. The student confirms arrival using the Reached Safely button.
4. If the timer expires without confirmation, the backend marks the check-in as overdue.
5. The system initiates an alert to the student's configured trusted contacts.

**Important:** Alerts are intended as a safety-support feature, not a guaranteed emergency response service. Students should still contact local emergency services when necessary.

---

## 🔐 Security & Privacy

Student safety and personal information are important considerations.

SquadRide aims to implement:

- Secure authentication.
- Protected student verification information.
- Password hashing.
- Environment-based configuration for secrets.
- Restricted access to squad information.
- Consent-based location sharing.
- Controlled access to emergency contact details.
- Appropriate retention and deletion of journey data.

---

## 🌱 Future Enhancements

- Real-time location sharing with explicit user consent.
- Interactive route visualization.
- More advanced destination matching.
- Smart auto-fare splitting.
- Push notifications for squad updates.
- College-specific commuting communities.
- Trusted walking groups.
- Improved emergency escalation workflows.

---

## 🎯 Our Vision

We envision a future where students don't have to choose between an expensive commute and an unsafe journey.

SquadRide transforms individual commuters into connected communities, making everyday transportation more affordable, coordinated, and safety-conscious.

**One destination. Shared journeys. Safer arrivals.**

---

## 👨‍💻 Our Team

Built with ❤️ by our hackathon team.

| Member | Responsibility |
|---|---|
| Iqbal | Database Design & PostgreSQL |
| Prince | Backend Development & Matching Logic |
| Vaibhav | Frontend Development |
| Akanksha | Frontend Development |

---

## 📄 License

This project is currently developed as a hackathon project. Licensing details will be added as the project evolves.
