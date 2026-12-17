/** The six core queries from the proposal (Section 07) plus constraint test cases (Table 2). */
export const QUERIES = [
  { id: 1, title: "Approved locations by country and tag",
    sql: `SELECT d.destination_id, d.name, d.country
FROM destinations d
JOIN destination_tags dt ON dt.destination_id = d.destination_id
JOIN tags t ON t.tag_id = dt.tag_id
WHERE d.status = 'approved' AND d.country = 'Uzbekistan' AND t.name = 'mountain'
ORDER BY d.name;` },
  { id: 2, title: "Most-liked locations",
    sql: `SELECT d.name, COUNT(l.user_id) AS likes
FROM destinations d LEFT JOIN likes l ON l.destination_id = d.destination_id
WHERE d.status = 'approved'
GROUP BY d.destination_id, d.name
ORDER BY likes DESC, d.name LIMIT 10;` },
  { id: 3, title: "Highest average rating (JOIN + AVG + GROUP BY + HAVING)",
    sql: `SELECT d.name, ROUND(AVG(r.rating),2) AS avg_rating, COUNT(*) AS reviews
FROM destinations d JOIN reviews r ON r.destination_id = d.destination_id
WHERE d.status = 'approved'
GROUP BY d.destination_id, d.name
HAVING COUNT(*) >= 3
ORDER BY avg_rating DESC, reviews DESC LIMIT 10;` },
  { id: 4, title: "Favorites of a user by date",
    sql: `SELECT d.name, f.created_at
FROM favorites f JOIN destinations d ON d.destination_id = f.destination_id
WHERE f.user_id = 2
ORDER BY f.created_at DESC;` },
  { id: 5, title: "Pending submissions",
    sql: `SELECT d.destination_id, d.name, d.country, u.full_name AS submitted_by, d.created_at
FROM destinations d LEFT JOIN users u ON u.user_id = d.created_by
WHERE d.status = 'pending'
ORDER BY d.created_at;` },
  { id: 6, title: "User contribution totals",
    sql: `SELECT u.full_name,
       COUNT(DISTINCT d.destination_id) AS submissions,
       COUNT(DISTINCT r.review_id)      AS reviews,
       COUNT(DISTINCT l.destination_id) AS likes_given
FROM users u
LEFT JOIN destinations d ON d.created_by = u.user_id
LEFT JOIN reviews r ON r.user_id = u.user_id
LEFT JOIN likes l ON l.user_id = u.user_id
GROUP BY u.user_id, u.full_name
ORDER BY submissions DESC, reviews DESC;` },
  { id: 7, title: "View: destination_popularity (top 10)",
    sql: `SELECT * FROM destination_popularity
ORDER BY likes DESC, avg_rating DESC LIMIT 10;` },
];

export const CONSTRAINT_CASES = [
  { id: "dup-favorite", title: "Duplicate favorite for one user/location",
    expect: "Composite PK rejects the second INSERT.",
    sql: `INSERT INTO favorites(user_id, destination_id) VALUES (1, 1);
INSERT INTO favorites(user_id, destination_id) VALUES (1, 1);` },
  { id: "bad-rating", title: "Review with rating = 7",
    expect: "CHECK constraint rejects the INSERT.",
    sql: `INSERT INTO reviews(user_id, destination_id, rating, comment) VALUES (1, 1, 7, 'too good');` },
  { id: "bad-fk", title: "Like for a destination that does not exist",
    expect: "Foreign key rejects the INSERT.",
    sql: `INSERT INTO likes(user_id, destination_id) VALUES (1, 999999);` },
  { id: "bad-latitude", title: "Destination with latitude = 123",
    expect: "CHECK constraint on latitude rejects the INSERT.",
    sql: `INSERT INTO destinations(name, country, latitude, longitude) VALUES ('Nowhere', 'Atlantis', 123, 0);` },
  { id: "dup-email", title: "Second user with the same e-mail",
    expect: "UNIQUE constraint on email rejects the INSERT.",
    sql: `INSERT INTO users(full_name, email, password_hash) VALUES ('Clone', 'admin@atlas.dev', 'x');` },
];
