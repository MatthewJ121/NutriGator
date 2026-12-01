# NutriGator

NutriGator is a full-stack nutrition tracker built with FastAPI and React. It provides account management, dated nutrition goals, meal logging, USDA FoodData Central search, daily progress summaries, and optional premium AI recommendations.

## Features

- Register, sign in, sign out, reset passwords, update passwords, and delete accounts
- Set daily targets for calories, protein, carbohydrates, cholesterol, trans fats, saturated fats, and total fats
- Search foods through USDA FoodData Central or enter custom nutrition values
- Log meals by meal type and local date/time, then edit or delete entries
- Review nutrient totals and progress for the selected day
- Browse meal history and manage premium account status
- Generate Gemini-based recommendations and chat for premium accounts

## Tech Stack

- **Frontend:** React 19, React Router, Vite, JavaScript
- **Backend:** Python, FastAPI, SQLAlchemy
- **Database:** PostgreSQL through Neon
- **Authentication:** Neon Auth / Better Auth
- **AI:** Google Gemini
- **Testing:** pytest, Node test runner, and Playwright

## Repository Layout

```text
backend/
  migrations/       SQL migrations
  routers/          FastAPI route modules
  tests/            pytest coverage
  database.py       SQLAlchemy models and environment loading
  main.py           FastAPI application
  setup_neon.py     Database setup helper
frontend/
  src/api/          API client modules
  src/nutrigator/   Application screens and components
  src/utils/        Shared frontend utilities
  src/hooks/        React hooks
  e2e/              Playwright tests
```

## Prerequisites

- Python 3.11 or newer
- Node.js 22 or newer
- npm
- A PostgreSQL database, preferably Neon
- A compatible Neon Auth / Better Auth service
- A Gemini API key for AI recommendations
- An optional USDA FoodData Central API key

## Backend Setup

From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Create `backend/.env.backend` with the required configuration:

```dotenv
DATABASE_URL=postgresql://...
BASE_AUTH_URL=https://.../auth
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FRONTEND_ORIGIN=http://localhost:5173

# Optional
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
AUTH_COOKIE_SAMESITE=lax
```

Initialize the database, then start the API:

```powershell
python setup_neon.py
uvicorn main:app --reload
```

The API is available at `http://localhost:8000`; interactive documentation is available at `http://localhost:8000/docs`.

## Frontend Setup

In a separate terminal:

```powershell
cd frontend
npm install
npm run dev
```

The frontend is served by Vite at `http://localhost:5173`.

Set `VITE_API_URL` in `frontend/.env` when the backend is not running on `http://localhost:8000`:

```dotenv
VITE_API_URL=http://localhost:8000
VITE_FDC_API_KEY=your_food_data_central_key
```

`VITE_FDC_API_KEY` is optional and defaults to the FoodData Central demo key.

## Main API Routes

- `POST /api/profiles/auth/register`
- `POST /api/profiles/auth/login`
- `POST /api/profiles/auth/logout`
- `DELETE /api/profiles/delete`
- `POST /api/profiles/password/forgot`
- `POST /api/profiles/password/reset`
- `POST /api/profiles/password/update`
- `POST /api/goals`
- `PUT /api/goals`
- `GET /api/goals`
- `DELETE /api/goals/{effective_date}`
- `POST /api/meals`
- `GET /api/meals/history`
- `GET /api/meals/{day}`
- `DELETE /api/meals/{meal_id}`
- `GET /api/progress/{day}`
- `GET /api/recommend`
- `POST /api/chat`
- `GET /health`

Compatibility routes such as `POST /meals`, `GET /meals/today`, and `GET /progress/today` remain available.

## Testing

Backend tests use FastAPI's test client and isolated SQLite databases:

```powershell
cd backend
python -m pytest
```

Frontend unit tests and production build:

```powershell
cd frontend
npm test
npm run build
npm run lint
```

Playwright end-to-end tests:

```powershell
cd frontend
npx playwright install chrome
npm run test:e2e
```

## Deployment

The included GitHub Actions workflows test the application and deploy the frontend to GitHub Pages. Configure these repository variables/secrets:

- `VITE_API_URL`: deployed HTTPS backend URL
- `DATABASE_URL`: production PostgreSQL connection string
- `BASE_AUTH_URL`: production Neon Auth endpoint
- `CORS_ALLOWED_ORIGINS`: comma-separated allowed frontend origins
- `GEMINI_API_KEY`: Gemini API key
- `VITE_FDC_API_KEY`: optional frontend FoodData Central key

Keep all secrets in deployment environment settings rather than in source files.

## License

No project-specific license has been added. The repository is currently intended for course and local-development use.