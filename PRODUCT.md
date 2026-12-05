# Product

## Platform

web

## Users

- **Guests**: a mix of Filipino and foreign travelers, mostly on phones, checking dates and requesting a stay at one of the GilMars Airbnb units, or sending an inquiry (no account needed to inquire). English copy and peso (₱) prices must be clear to both groups.
- **Staff (admin) and owner (super_admin)**: handle requests, down payments, the calendar, and inquiries between other work, on a laptop and sometimes a phone. The owner holds every admin power; no other admins are hired yet.
- **Capstone evaluators** (Our Lady of Fatima University): will also review the app, so it must read as a real working business product.

## Product Purpose

StaySync is a reservation and inquiry management web app for GilMars Airbnb (2 units). Guests see availability, request an overnight stay or a day tour, send the down payment reference, send inquiries, and review completed stays. Staff record the down payment, confirm reservations (which emails the guest a confirmation), enter Airbnb bookings by hand, and answer categorized inquiries. Success: no double bookings, and requests and inquiries handled from one place.

## Positioning

Direct booking and inquiry handling for a small multi-unit Airbnb, with booking rules enforced in the database and a fixed down payment recorded before confirmation. Not a channel manager: no Airbnb calendar sync.

Business rules, roles and scope limits: see README.md and the database migrations.

## Brand Commitments

- Names: GilMars (business), StaySync (app). Voice: formal, plain and courteous (see DESIGN.md §10).
- Logo exists at `src/assets/logo.png`: an arched "G" mark in deep green with a tan bar, a serif "GilMars" wordmark, and a spaced "StaySync" line. The app palette is aligned to the logo (brand green `#1f4e4b`, tan accent `#c9a27a`).
- Look: clean modern hospitality (see DESIGN.md): warm paper ground, Fraunces headings, Hanken Grotesk body, soft layered shadows, subtle 6px radii, and the `BrandMark` SVG for the arched "G".

## Evidence on Hand

- Logo: `src/assets/logo.png`. Hero image: `src/assets/hero.png`. Favicon: `public/favicon.svg`.
- Guests can review completed stays in the app. Show only real submitted reviews; do not invent testimonials, ratings, or customer counts.

## Product Principles

1. The database is the source of truth; the interface never implies a booking is held before staff confirm it.
2. Guests should reach a stay request in few steps from a phone.
3. Staff screens favor scanning and speed over decoration.
4. Say what happened and what to do next, in plain words a non-native English reader can follow.
5. No claims the system cannot back: payment happens outside the app, there is no live Airbnb sync, and the only email is the booking confirmation.

## Accessibility & Inclusion

Target WCAG 2.1 AA with keyboard, screen reader, zoom, and reduced-motion support (DESIGN.md §1). Touch targets at least 44px.
