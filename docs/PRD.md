# Project PRD: TO DONE

## 1. Project Overview

TO DONE is a tactile, "honest object" task and career planning application. It reimagines digital productivity through the metaphor of thermal-printed receipts and archival ledger books, moving away from generic UI trends toward a high-fidelity, physical aesthetic.

## 2. Brand Identity & Design Principles

- Tactile Nostalgia: the UI should feel like a physical object, including thermal paper, metal trays, and ink stamps.
- Honest Objects: high-contrast black and white, dithered images, and monospaced typography.
- Archival Utility: transactions are permanent records. The app emphasizes "Committed to Record" over temporary task lists.
- Minimalist Staging: designs are presented as objects resting on textured surfaces with soft, realistic shadows.

## 3. Visual Language: Tactile Registry

- Typography: Courier Prime for data, with heavy sans-serif for brand headers.
- Palette: Ink Black `#2b2622`, Receipt White `#fdf8f7`, and stamp red for approvals.
- Texture: subtle paper grain and thermal print imperfections.
- Shapes: sharp paper corners, heavy block buttons, dotted separators.

## 4. Core User Flows

### Authentication

The login screen is a restricted-access receipt with Registry ID, Passcode, and a heavy authorization action.

### Daily Receipt

A thermal-printed log of the day's activity with timestamps, completion slashes, approved stamps, scheduled time, and terminal barcode metadata.

### Ledger Archive

A three-year career roadmap presented as a heavy ledger book, split between achieved history and future planning.

### Personnel File

A confidential archival document with a dithered portrait, editable file fields, service summaries, and sign-out stamp.

## 5. Motion & Interaction

- Receipt Spindle: completed receipts are physically stacked onto a metal needle holder.
- Stacking Logic: records should appear at slightly random angles and offsets, reinforcing the feeling of a real object.

## 6. Technical Direction

- Current production: static HTML/CSS/JS with Vercel Functions and Supabase persistence.
- Target production: Next.js, Tailwind CSS, modular Tactile Registry tokens, and Three.js for the final 3D spindle interaction.
