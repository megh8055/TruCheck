# TruCheck Backend Server

This directory contains the local backend server for the TruCheck extension. It uses **Node.js**, **Express**, and **SQLite** to manage user subscriptions and family monitoring data.

## Prerequisites
- Node.js installed on your machine.

## Setup & Run

1.  **Install Dependencies**:
    Open a terminal in this `server` directory and run:
    ```bash
    npm install
    ```

2.  **Start the Server**:
    ```bash
    node server.js
    ```
    The server will start on `http://localhost:3000`.

## API Endpoints

- `POST /api/login`: Create or retrieve a user by email.
- `POST /api/upgrade`: Upgrade a user to Premium status.
- `GET /api/family/:email`: Get family members for a user.
- `POST /api/family`: Add a family member (Premium only).
- `DELETE /api/family`: Remove a family member.
- `POST /api/settings`: Update alert settings.

## Database
The server uses a local SQLite file `trucheck.db` which is automatically created on the first run.
