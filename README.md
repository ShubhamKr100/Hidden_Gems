# Hidden Gems

Hidden Gems is a MERN platform I built to connect travellers with local hosts who offer home-cooked meals and homestays. I built it because travellers often have to search across separate places for local food, stays, reviews, and booking updates. Hidden Gems brings those steps into one flow: travellers can discover a host, compare meal or stay details, request a booking, and track its status, while hosts can publish their offering and manage incoming requests.

**Live frontend:** [hidden-gems-app-dun.vercel.app](https://hidden-gems-app-dun.vercel.app/)

## 1. Project Overview

Travellers can:

- Browse featured hosts and search hosts by city.
- Open a host profile with kitchen, meal, stay, image, rating, and review details.
- Request a meal, a stay, or both for selected dates and guests.
- See booking status and payment state in **My Bookings**.
- Add reviews and request a short Gemini summary of a host's reviews.
- Register, log in, update their profile, and reset a forgotten password.

Hosts can:

- Become a host and create a kitchen profile.
- Configure meal and stay offerings, prices, descriptions, location, and images.
- Edit their profile from **My Kitchen**.
- Review incoming bookings, confirm or cancel pending requests, and see the pending count in the navigation bar.

## 2. Problem and Solution

| Problem | Solution | Example |
| --- | --- | --- |
| Travellers need one place to discover local meals and stays, compare options, and track bookings. | City search, host detail pages, reviews, booking status, and payment state are connected in one React workflow. | A traveller searches Jaipur, opens a host, selects a home-cooked meal for two, submits a booking, and follows it in **My Bookings** until the host confirms it. |
| Local hosts need a simple way to list their offering and manage requests. | A host profile stores meal and stay details, and a host dashboard lists requests with confirm/cancel actions. | The host receives the pending request, confirms it, and the traveller can then start Stripe Checkout. |

## 3. Key Features

### Traveller

- **Discovery:** Home loads up to four featured hosts. Find Meals searches host profiles by city, with case-insensitive matching on the backend.
- **Host profiles:** A public host page shows the kitchen name, description, address, city, images, meal and stay offerings, prices, rating, and reviews.
- **Bookings:** A logged-in traveller submits guest details, dates, selected services, and a total price. New bookings start as `Pending` and appear in My Bookings.
- **Payment:** After a host confirms a booking, the traveller can open a Stripe Checkout session. A return page then calls the backend to record the booking as paid.
- **Reviews:** Logged-in users can submit a rating and comment for a host. The backend recalculates the host's average rating and review count.
- **Authentication:** Registration and login return a JWT saved by the frontend. Profile updates and password reset are also supported.

### Host

- **Host onboarding:** A traveller can become a host. This creates a `HostProfile`, changes the user's role to `host`, and links the profile to the user.
- **Listing management:** Hosts can edit their kitchen, address, city, photos, meal details, stay details, and prices.
- **Booking management:** Hosts see bookings for their own profile, including traveller contact fields, and may move a booking from `Pending` to `Confirmed` or `Cancelled`.

### Shared Workflows

- **JWT-protected actions:** The frontend stores the token and sends it as a Bearer token for protected requests. Host-only routes add a role check and ownership check.
- **Gemini review summaries:** The active host details page requests a summary from up to 20 stored reviews. Fewer than three reviews returns a clear “Not enough reviews” message; missing Gemini configuration or a failed request returns an unavailable message.
- **Gemini recommendations:** The active backend also exposes a public recommendation endpoint that sends host data and a traveller query to Gemini and returns matching host documents. No active frontend page currently calls this endpoint.
- **Email flow:** Forgot-password requests create a 15-minute reset token and send a Gmail SMTP email containing the frontend reset link.

## 4. Architecture

### Layers

- **Frontend:** React 19 with Vite and React Router renders the pages in [App.jsx](hidden-gems-app/src/App.jsx). Active pages currently use direct Axios requests to the deployed API URL. [api.js](hidden-gems-app/src/api.js) provides a configurable Axios client and token interceptor, and is used by the navbar, but it is not yet the shared client for every page.
- **Backend:** [index.js](backend/index.js) starts Express, enables CORS and JSON parsing, connects to MongoDB, defines request handlers and routes, and registers not-found and error middleware.
- **Data:** Mongoose maps [User.js](backend/models/User.js), [HostProfile.js](backend/models/HostProfile.js), [Booking.js](backend/models/Booking.js), and [Review.js](backend/models/Review.js) to MongoDB collections.
- **External services:** Stripe creates Checkout sessions, Gemini generates recommendation and review-summary text, and Nodemailer sends password-reset email through Gmail SMTP.

```mermaid
flowchart LR
    Browser[React + Vite browser app] -->|Axios / JSON / Bearer JWT| API[Express API]
    API --> Auth[JWT and host middleware]
    API --> Handlers[Route handlers in index.js]
    Handlers --> Mongo[(MongoDB via Mongoose)]
    Handlers --> Stripe[Stripe Checkout]
    Handlers --> Gemini[Google GenAI SDK]
    Handlers --> SMTP[Gmail SMTP via Nodemailer]
    Stripe -->|return URL| Browser
    Gemini -->|summary or recommendations| Browser
```

### Data relationships

- A `User` is the account and stores the role, password hash, optional phone number, and optional `hostProfile` reference.
- A `HostProfile` belongs to one user through its `user` reference and stores the kitchen and offering details.
- A `Booking` references both the traveller `User` and the target `HostProfile`. It stores dates, guest count, selected meal/stay services, prices, `status`, and Stripe tracking fields (`isPaid`, `paidAt`, and `paymentId`).
- A `Review` references the reviewed `HostProfile` and the authoring `User`, while also storing the author's display name, rating, comment, and timestamps.

### Authentication, roles, and ownership

`protect` reads `Authorization: Bearer <token>`, verifies the JWT with `JWT_SECRET`, and loads the user without its password. `host` then checks `req.user.role === 'host'`.

For example, `PUT /api/bookings/:id/status` uses both middleware functions. Its handler additionally loads the host profile for the logged-in user and compares that profile ID with `booking.host`, so one host cannot update another host's booking. The handler also only allows `Pending` bookings to become `Confirmed` or `Cancelled`.

### Booking request walkthrough

1. The browser loads a host and its reviews with Axios.
2. The traveller submits the booking form to `POST /api/bookings` with a JWT.
3. Express verifies the token, checks that the host exists, and creates a `Booking` document with `status: "Pending"`.
4. MongoDB stores the booking and Express returns the created document.
5. The traveller loads `GET /api/bookings/mybookings`; Mongoose populates basic host information and returns the current status and payment fields.
6. A host loads their bookings, confirms or cancels the request, and the traveller sees the updated document on the next refresh.

## 5. Booking, Payment, and AI Workflows

### Booking and payment

```mermaid
sequenceDiagram
    participant T as Traveller browser
    participant A as Express API
    participant DB as MongoDB
    participant H as Host browser
    participant S as Stripe Checkout

    T->>A: POST /api/bookings with Bearer JWT
    A->>DB: Save booking with status Pending and isPaid false
    DB-->>A: Booking document
    A-->>T: 201 booking
    H->>A: PUT /api/bookings/:id/status { status: Confirmed }
    A->>DB: Check host ownership and update status
    DB-->>A: Confirmed booking
    A-->>H: Updated booking
    T->>A: POST /api/bookings/:id/checkout
    A->>DB: Load confirmed booking
    A->>S: Create INR card Checkout session
    S-->>A: Checkout URL
    A-->>T: Checkout URL
    T->>S: Complete Checkout
    S-->>T: Redirect to /payment-success/:id
    T->>A: PUT /api/bookings/:id/pay
    A->>DB: Set isPaid true, paidAt, and paymentId
    DB-->>A: Updated booking
    A-->>T: Paid booking
```

The active checkout trigger is `POST /api/bookings/:id/checkout`, and it only creates a session when the booking status is `Confirmed`. The backend uses Stripe Checkout in INR and returns to `/payment-success/:id` on success or `/my-bookings` on cancellation. The return page calls `PUT /api/bookings/:id/pay`; that handler sets `isPaid: true`, records `paidAt`, and stores the request's `paymentId` or the fallback `stripe_checkout_success`.

This implementation does **not** include a Stripe webhook or server-side Checkout Session verification. Therefore, `isPaid` is currently marked by the return-page request, not by an independently verified Stripe event. Use Stripe test mode for payment testing.

### Review summaries and recommendations

The active host details page sends `{ hostId }` to `POST /api/ai/summarize`. The backend reads up to 20 reviews from MongoDB, returns a no-summary message when there are fewer than three, and otherwise sends the review text to the Google GenAI SDK:

- SDK: `@google/genai` using `GoogleGenAI`.
- Model: `GEMINI_GENERATION_MODEL`, defaulting to `gemini-3.1-flash-lite`.
- Output: a short response intended to cover pros, cons, and a verdict; the page displays it under the review section.
- Failure behavior: the API returns `Review summary is temporarily unavailable.` when the key is missing or generation fails, and the page shows its request error.

The public `POST /api/ai/recommend` handler sends the current host data and the user's query to the same configured model, asks Gemini for host IDs, and returns the matching host documents. It is implemented in the backend, but there is no active route-level UI calling it today.

## 6. API and Project Structure

All paths below are relative to the backend base URL, for example `https://hidden-gems-backend-q048.onrender.com/api`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/users/register` | Public | Create a traveller account and return a JWT. |
| POST | `/users/login` | Public | Authenticate a user and return a JWT. |
| GET, PUT | `/users/profile` | JWT | Read or update the current profile. |
| POST | `/users/forgotpassword` | Public | Create a reset token and send a reset email. |
| PUT | `/users/resetpassword/:token` | Public | Set a new password with a valid, unexpired token. |
| POST | `/host/register` | JWT | Create a host profile and promote the user to `host`. |
| GET, PUT | `/host/myprofile` | JWT | Read or update the current host profile. |
| GET | `/host/featured` | Public | Return up to four hosts sorted by rating. |
| GET | `/host/search?city=` | Public | Search hosts by city, or return all hosts when no city is supplied. |
| GET | `/host/:id` | Public | Return one host profile. |
| GET, POST | `/hosts/:id/reviews` | GET public; POST JWT | Read reviews or add a review for a host. |
| POST | `/bookings` | JWT | Create a pending meal/stay booking. |
| GET | `/bookings/mybookings` | JWT | List the current traveller's bookings. |
| GET | `/bookings/host` | JWT + host | List bookings for the current host profile. |
| GET | `/bookings/host/pending-count` | JWT + host | Return the current host's pending count. |
| PUT | `/bookings/:id/status` | JWT + host | Confirm or cancel an owned pending booking. |
| POST | `/bookings/:id/checkout` | JWT | Create a Stripe Checkout URL for a confirmed booking. |
| PUT | `/bookings/:id/pay` | JWT | Mark a booking paid from the payment-success flow. |
| POST | `/ai/summarize` | Public | Summarize at least three stored reviews with Gemini. |
| POST | `/ai/recommend` | Public | Ask Gemini to select matching hosts from current host data. |

### Repository tree

```text
Hidden_Gems/
├── backend/
│   ├── index.js
│   ├── controllers/aiController.js
│   ├── middleware/authMiddleware.js
│   ├── middleware/errorMiddleware.js
│   ├── models/Booking.js
│   ├── models/HostProfile.js
│   ├── models/Review.js
│   ├── models/User.js
│   ├── utils/generateToken.js
│   ├── utils/sendEmail.js
│   ├── .env.example
│   └── package.json
├── hidden-gems-app/
│   ├── src/App.jsx
│   ├── src/api.js
│   ├── src/components/
│   ├── src/pages/
│   ├── vite.config.js
│   └── package.json
└── README.md
```

Key entry points are [backend/index.js](backend/index.js), [backend/middleware/authMiddleware.js](backend/middleware/authMiddleware.js), [backend/models/Booking.js](backend/models/Booking.js), [hidden-gems-app/src/App.jsx](hidden-gems-app/src/App.jsx), [hidden-gems-app/src/pages/HostDetailsPage.jsx](hidden-gems-app/src/pages/HostDetailsPage.jsx), and [hidden-gems-app/src/pages/MyBookingsPage.jsx](hidden-gems-app/src/pages/MyBookingsPage.jsx).

## 7. Local Setup and Configuration

The repository has separate `package.json` files. Run the frontend and backend in separate PowerShell terminals.

### Clone and install

```powershell
git clone https://github.com/ShubhamKr100/Hidden_Gems.git
cd Hidden_Gems

cd hidden-gems-app
npm install
```

Open a second PowerShell terminal:

```powershell
cd Hidden_Gems\backend
npm install
Copy-Item .env.example .env
```

Fill `.env` with your own values. Do not commit it or print it in a terminal.

### Run locally

Frontend terminal:

```powershell
cd Hidden_Gems\hidden-gems-app
npm run dev
```

Backend terminal:

```powershell
cd Hidden_Gems\backend
npm run dev
```

The backend script uses `nodemon index.js`. For a production-style local start, use `npm start` in `backend/`. The frontend also provides `npm run build`, `npm run preview`, and `npm run lint`.

### Environment variables

| Variable | Purpose | Required for |
| --- | --- | --- |
| `MONGO_URI` | MongoDB connection string used by Mongoose. | All backend data features. |
| `JWT_SECRET` | Signs and verifies login tokens. | Login and all JWT-protected actions. |
| `PORT` | Backend listening port; defaults to `5000`. | Backend startup configuration. |
| `CLIENT_URL` | Frontend origin used by password-reset links and Stripe return URLs. | Password reset and Stripe Checkout return flow. |
| `STRIPE_SECRET_KEY` | Server-side Stripe SDK key. | Checkout session creation. Use a test key locally. |
| `GEMINI_API_KEY` | Google GenAI API key. | Review summaries and recommendations. |
| `GEMINI_GENERATION_MODEL` | Gemini model name; defaults to `gemini-3.1-flash-lite`. | Gemini workflows. |
| `SMTP_EMAIL` | Gmail account used by Nodemailer. | Forgot-password email. |
| `SMTP_PASSWORD` | Gmail app password used by Nodemailer. | Forgot-password email. |
| `FROM_NAME` | Optional sender name; defaults to `Hidden Gems`. | Forgot-password email presentation. |
| `VITE_API_URL` | Base URL for the Axios client in [api.js](hidden-gems-app/src/api.js); expected to include `/api`. | Shared-client calls such as the navbar pending count. |

The committed [backend/.env.example](backend/.env.example) lists the MongoDB, Gemini, port, client URL, and Stripe variables. `JWT_SECRET` and the SMTP variables are also required by active code and should be added to the local `.env` because they are not currently listed in that example file.

To point the shared frontend client at a local API, create `hidden-gems-app/.env` with:

```text
VITE_API_URL=http://localhost:5000/api
```

The current active pages still contain direct Axios URLs for most requests, so this variable alone does not redirect every page to localhost. For a fully local frontend, those active URLs need to be changed to the shared client or to the local base URL. Keep `CLIENT_URL=http://localhost:5173` in the backend `.env` for local reset links and Stripe return URLs.

To try a booking and review summary locally, seed or create at least one host profile, register one traveller, and create at least three reviews for the host. Then search for the host, submit a booking, and have a host account confirm it. The summary endpoint will return the “Not enough reviews” response until three reviews exist.

## 8. Deployment and Verification

- **Frontend:** The deployed Vercel app is [hidden-gems-app-dun.vercel.app](https://hidden-gems-app-dun.vercel.app/).
- **Backend:** The deployed Render service is [hidden-gems-backend-q048.onrender.com](https://hidden-gems-backend-q048.onrender.com/). Its API base is `https://hidden-gems-backend-q048.onrender.com/api`.
- **Frontend API configuration:** `VITE_API_URL` is supported by `src/api.js`, but most active pages currently use the deployed API URL directly.
- **Backend frontend-origin configuration:** `CLIENT_URL` controls password-reset links and Stripe Checkout success/cancel URLs. CORS is enabled globally with `app.use(cors())`.

These URLs are the configured deployment targets in the code and project brief. They should not be treated as proof that every workflow has been live-tested. In particular, live availability depends on the deployed environment's MongoDB, JWT, Stripe, Gemini, and SMTP configuration.

### Traveller demo

1. Register or log in.
2. Open **Find Meals**, search a city, and open a host.
3. Review the meal/stay details and existing reviews.
4. If at least three reviews exist, select **Summarize Reviews**.
5. Choose a service and dates, submit the booking, and open **My Bookings**.
6. After a host confirms the request, select the payment action to open Stripe Checkout.

### Host demo

1. Log in as a traveller and open **Become a Host**.
2. Add the kitchen, location, images, meal, and/or stay details.
3. Open **Host Bookings** to inspect incoming requests.
4. Confirm or cancel a pending booking. The traveller sees the new status on the next refresh.

### Verification commands

From `hidden-gems-app/`:

```powershell
npm run lint
npm run build
```

From `backend/`:

```powershell
npm start
```

The repository also includes `backend/test-ai.js`, but it is a diagnostic script rather than a registered package script. Run it only after reviewing its source and providing the environment it expects; it is not part of the normal app startup or verification path. A real payment is not required to test booking creation or host confirmation: stop after the booking reaches `Confirmed`. To test the payment branch, use Stripe test-mode credentials and Stripe's test card flow rather than a live charge.

## Scope note

Hidden Gems does not currently implement the separate Tourist Heart features sometimes associated with this project, such as RAG, Atlas Vector Search, an AI trip planner, or photo-to-listing generation. They are intentionally not described here.
