# SyncTube — YouTube Watch Party System

A full-stack, real-time **YouTube Watch Party** application built with React, TypeScript, Vite, Tailwind CSS, Express, and Socket.IO.

**Live Client:** https://synctube-five.vercel.app/

## Features

- **Real-Time Synchronized Playback**: Play, pause, seek, and switch YouTube videos across all participants using the official **YouTube IFrame Player API**.
- **Echo-Loop Prevention & Drift Compensation**: Server tracks `playState`, `currentTime`, and `lastUpdatedAt` for drift compensation; client player uses authoritative anchors and remote-sync guards so remote sync updates never echo back to the server.
- **Object-Oriented Backend**: Clean separation into `Participant`, `Room`, `RoomManager` (behind `IRoomRepository` for easy PostgreSQL/Redis migration), and `SocketHandler`.
- **Strict Role-Based Access Control (Backend-Enforced)**:
  - **Host**: Full playback control, change video, approve/decline requests, promote/demote participants & moderators, transfer host, kick members, update room settings.
  - **Moderator**: Playback control, change video, approve/decline requests, toggle viewers/participants, kick viewers/participants.
  - **Participant**: Playback control, change video, live chat, emoji reactions.
  - **Viewer**: Watch-only playback (interaction-locked), live chat, emoji reactions, and ability to request playback control.
- **Waiting Room & Control Approval**: Optional host join approval (`requireJoinApproval`) and viewer-to-participant control requests (`ApprovalRequestsPanel`).
- **Live Chat, Floating Reactions & Share Modal**: Real-time chat with system events, animated floating emoji reactions (`ReactionsOverlay`), recent room history (`localStorage`), keyboard shortcuts (`Space` play/pause, `M` mute, `Esc` close menus), and invite link/code sharing (`ShareModal`).

## Project Structure

```text
youtube-watch-party/
├── backend/
│   ├── src/
│   │   ├── models/        # Participant.ts, Room.ts, types.ts
│   │   ├── managers/      # RoomManager.ts
│   │   ├── handlers/      # SocketHandler.ts
│   │   ├── utils/         # youtube.ts, idGenerator.ts
│   │   └── server.ts      # Express + HTTP + Socket.IO server entry
│   ├── tests/
│   │   └── watchParty.test.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/    # YouTubePlayer.tsx, ControlsBar.tsx, ParticipantList.tsx, ApprovalRequestsPanel.tsx, ChatPanel.tsx, ReactionsOverlay.tsx, ShareModal.tsx, RoleBadge.tsx, SyncTubeLogo.tsx
│   │   ├── pages/         # HomePage.tsx, RoomPage.tsx
│   │   ├── hooks/         # useSocket.ts
│   │   ├── types/         # index.ts
│   │   ├── utils/         # youtube.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   ├── vercel.json
│   └── .env.example
└── README.md
```

## Getting Started (Local Development)

### 1. Start the Backend

```bash
cd youtube-watch-party/backend
npm install
npm run dev
```

The backend runs on `http://localhost:4000` by default (configurable via `PORT` and `CORS_ORIGIN`).

### 2. Start the Frontend

```bash
cd youtube-watch-party/frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api` and `/socket.io` requests to `http://localhost:4000` automatically (or set `VITE_API_URL` in `.env`).

## Deployment

### Backend (Render / Railway / Fly.io)
Deploy `youtube-watch-party/backend` as a persistent Node.js web service (WebSockets and in-memory room state require a long-running process):
- **Root Directory**: `youtube-watch-party/backend`
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Environment Variables**:
  - `CORS_ORIGIN=https://synctube-five.vercel.app`

### Frontend (Vercel)
Deploy `youtube-watch-party/frontend` as a static Vite SPA (`vercel.json` handles `/room/:roomId` rewrites to `/index.html`):
- **Root Directory**: `youtube-watch-party/frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_URL=https://synctube-backend-swrt.onrender.com`

## Scripts

- **Backend**:
  - `npm run dev` — Run with `tsx watch`
  - `npm run typecheck` — Run `tsc --noEmit`
  - `npm run build` — Compile TypeScript to `dist/`
  - `npm test` — Run backend unit and REST API tests
- **Frontend**:
  - `npm run dev` — Start Vite dev server
  - `npm run typecheck` — Run `tsc -b --noEmit`
  - `npm run build` — Typecheck and bundle production assets to `dist/`
  - `npm run preview` — Preview the production `dist/` bundle locally

## REST Endpoints

- `GET /api/health` — Returns service health, uptime, and active room count.
- `GET /api/rooms/:roomId` — Returns public summary metadata for an active room (`404` if not found).
