# SP Convertor

A single-page Stored Procedure (SP) migration frontend built with **React**, **Vite**, and **Tailwind CSS v4**, inspired by a clean side-by-side code runner layout.

## Features

- **Minimal Top Navigation**: Displays the **SP Convertor** title.
- **Side-by-Side Resizable Code Workspace**:
  - **Left Panel**: Editable monospace input (`JetBrains Mono`) with line numbers, Light/Dark SQL syntax highlighting, Source dialect dropdown (**`MSSQL`**, **`MySQL`**, **`PostgreSQL`**), **Wrap** SQL structurer (formats single-line / unstructured SPs into indented multi-line SQL), **`.sql` File Upload & Drag-and-Drop**, one-click `Sample` loader, `Tab`/`Shift+Tab` indentation, `Ctrl+Z` / `Ctrl+Y` (`Ctrl+Shift+Z`) undo/redo history, automatic formatting when pasting escaped `\n` / `\r\n` / `\t` or JSON-quoted SQL, `Clear` action, and `Ctrl+Enter` / `Cmd+Enter` shortcut.
  - **Right Panel**: Read-only converted output viewer with line numbers, Target dialect dropdown (**`PostgreSQL`**, **`MSSQL`**, **`MySQL`**), Light/Dark syntax highlighting, **Dark / Light Editor Theme Toggle**, **Side-by-Side Diff View**, loading state, clean left-accent error state (with Copy, Retry & Dismiss), `.sql` download, and one-click **Copy** button.
  - **Resizable Divider**: Drag the center handle on desktop to resize panels (double-click or press `Home` to reset).
- **Bottom Action Bar**: Live **Backend Health Indicator** (`GET /health_check`), centered **Convert** button with `Ctrl + Enter` shortcut hint, and conversion duration badge, sending the source SP to `{{base_url}}/api/v1/migrations`.

## Project Structure

```text
sp_migration_frontend/
├── .env                    # Local environment configuration
├── .env.example            # Example environment variables
├── .gitignore
├── index.html
├── package.json
├── vite.config.js          # Vite + @tailwindcss/vite configuration
├── README.md
└── src/
    ├── main.jsx            # React entry point
    ├── App.jsx             # Main single-page layout and state management
    ├── index.css           # Tailwind CSS v4 import and custom scrollbar styles
    ├── components/
    │   ├── Navbar.jsx      # Top bar ("SP Convertor")
    │   ├── CodePanel.jsx   # Shared split code editor / output & diagnostic console panel
    │   ├── DiffViewer.jsx  # Side-by-side MSSQL -> PostgreSQL line diff viewer
    │   └── ConvertFooter.jsx # Bottom bar with Backend Health indicator and Convert button
    ├── hooks/
    │   └── useTextareaHistory.js # Undo/redo history stack for the source SP editor
    ├── services/
    │   └── migrationApi.js # Client for POST /api/v1/migrations & GET /health_check
    └── utils/
        ├── clipboard.js    # Clipboard helper with legacy fallback
        ├── spFormatter.js  # Auto-format/unescape pasted SP newlines & tabs
        ├── sqlDiff.js      # Side-by-side LCS line diff utility
        └── sqlHighlighter.js # Light/Dark dialect-aware SQL syntax tokenizer
```

## Getting Started

### Prerequisites

- Node.js 18+ and npm

### Installation

```bash
npm install
```

### Environment Configuration

Update `.env` (copied from `.env.example`) with your backend base URL and Bearer token:

```env
VITE_API_BASE_URL=http://localhost:8000
VITE_API_TOKEN=<your_access_token>
```

`VITE_API_TOKEN` is required to convert stored procedures (`Authorization: Bearer <token>`). Generate an `access_token` via `POST /api/v1/token`, paste it into `.env`, and restart `npm run dev`.

The app sends `POST` requests to:

```text
{{VITE_API_BASE_URL}}/api/v1/migrations
```

#### API Request & Response Contract

In `src/services/migrationApi.js`:
- **Dev Proxy**: During `npm run dev`, Vite proxies `/api` requests to `VITE_API_BASE_URL` (configured in `vite.config.js`) to avoid browser CORS issues. Production builds send requests directly to `{{VITE_API_BASE_URL}}/api/v1/migrations`.
- **Request**:
  ```json
  {
    "source": "mssql",
    "target": "postgres",
    "source_code": "<pasted stored procedure>"
  }
  ```
  (`source` supports `"mssql"`, `"mysql"`, or `"postgres"` in the Source dropdown; `target` supports `"postgres"`, `"mssql"`, or `"mysql"` in the Converted dropdown.)
- **Response**: Reads `data.converted_code` (and any `data.issues` warnings) from the standard `{ status_code, message, data: { source, target, converted_code, issues } }` envelope (with fallback support for common fields).

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
