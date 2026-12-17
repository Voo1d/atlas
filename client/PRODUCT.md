# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Travellers and nature lovers who want to find remarkable natural destinations, save favourites, read and write reviews and suggest new places. A second role, the administrator, reviews submitted places before they go public. At the university defence the app is shown on a laptop to an instructor, so the working screens must read well at laptop size.

## Product Purpose
ATLAS is a community atlas of extraordinary natural places. A relational database (PostgreSQL) holds users, places, images, tags, likes, favourites and reviews. The app doubles as a Database Systems and Data Structures course project: a Trie powers search suggestions, a hash table serves place lookups by id, and a min-heap builds the Top 10. Success is a catalogue people can browse, filter, map and contribute to, and a project whose database and data-structure work can be shown and explained live.

## Positioning
A community-curated catalogue where every place is moderated before it appears, and where the data structures behind search, lookup and ranking are visible in the product (Lab page) instead of hidden.

## Operating Context
Pages: Explore (filters, cards, map), Place detail (gallery, reviews, nearby), Top 10, Saved and My submissions, Submit, Admin moderation, Lab (benchmarks, live structures, SQL and constraint tests), Login. Seed data: 101 approved places, 12 users, tags, likes, reviews. Local stack: React, TypeScript, Tailwind v4, Leaflet, Express, PostgreSQL.

## Capabilities and Constraints
Roles: visitor, member, admin. All routes and functions must keep working. The Lab page must stay: it carries the benchmark and SQL evidence for the course defence. Map tiles come from OpenStreetMap; images in the seed are random stock photos and may be missing offline, so image slots need a good fallback.

## Brand Commitments
The name is ATLAS. Nothing else (tagline, copy, visuals) is binding.

## Evidence on Hand
Real data in PostgreSQL (101 places). Benchmarks are measured, not invented. No testimonials, customers or press exist and none may be fabricated.

## Product Principles
1. Places come first: imagery and facts lead, chrome recedes.
2. Trust through moderation: status (pending, approved, rejected) is always visible and honest.
3. Show the machinery: timings, sizes and queries are presented as evidence, labelled as measured.
4. Works on a laptop under demo conditions: legible, fast, no empty-looking states.

## Accessibility & Inclusion
Readable contrast on a laptop screen and projector, visible keyboard focus, no information carried by colour alone.
