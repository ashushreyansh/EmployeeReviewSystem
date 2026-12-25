# Employee Review System
![Tests](https://github.com/ashushreyansh/EmployeeReviewSystem/actions/workflows/test.yml/badge.svg)

A web app where admins manage employees and assign performance reviews, and employees write and receive feedback.

**Live demo:** https://employeereviewsystem-xskd.onrender.com/
(Free hosting, so the first load can take about a minute.)

## Features
- Admins can add, update and remove employees
- Admins can assign and edit performance reviews
- Employees complete the reviews assigned to them
- Employees read feedback about themselves, without reviewer names
- Hashed passwords, login rate limiting and security headers

## Tech stack
Node.js, Express, MongoDB (Mongoose), Passport, EJS, deployed on Render with MongoDB Atlas.

## Run locally
1. Clone the repo and run `npm install`
2. Create a `.env` file in the project root:

   ```
   MONGODB_URI=your_mongodb_connection_string
   SESSION_SECRET=a_long_random_string
   ```

3. Run `npm run dev` and open http://localhost:3000

## Create the first admin
Sign up, then change that user's `role` to `admin` in the database and log in again.
