-- ATLAS relational schema (3NF) -- PostgreSQL 16
DROP VIEW IF EXISTS destination_popularity;
DROP TABLE IF EXISTS collection_items, collections, visits, destination_best_months, reviews, favorites, likes, destination_tags, tags, destination_images, destinations, users CASCADE;

CREATE TABLE users (
  user_id       SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE destinations (
  destination_id SERIAL PRIMARY KEY,
  created_by     INT REFERENCES users(user_id) ON DELETE SET NULL,
  name           VARCHAR(160) NOT NULL,
  country        VARCHAR(100) NOT NULL,
  region         VARCHAR(100),
  description    TEXT,
  latitude       NUMERIC(9,6) NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
  longitude      NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  status         VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  elevation_m    INT CHECK (elevation_m BETWEEN -500 AND 9000),
  created_at     TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE destination_images (
  image_id       SERIAL PRIMARY KEY,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  image_url      TEXT NOT NULL,
  display_order  INT NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  credit         TEXT,
  license        VARCHAR(60),
  source_url     TEXT
);

CREATE TABLE tags (
  tag_id SERIAL PRIMARY KEY,
  name   VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE destination_tags (
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  tag_id         INT NOT NULL REFERENCES tags(tag_id) ON DELETE CASCADE,
  is_primary     BOOLEAN NOT NULL DEFAULT false,  -- the place's main display category
  PRIMARY KEY (destination_id, tag_id)
);
-- at most one primary tag per place (partial unique index: only rows WHERE is_primary count)
CREATE UNIQUE INDEX uq_destination_primary_tag ON destination_tags(destination_id) WHERE is_primary;

CREATE TABLE likes (
  user_id        INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  created_at     TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);

CREATE TABLE favorites (
  user_id        INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  created_at     TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);

CREATE TABLE reviews (
  review_id      SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  rating         INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment        TEXT,
  created_at     TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (user_id, destination_id)
);

-- best months to visit: one row per (destination, month), so no list is stored in a column (1NF)
CREATE TABLE destination_best_months (
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  month          SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  PRIMARY KEY (destination_id, month)
);

CREATE TABLE visits (
  user_id        INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  visited_at     TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);

CREATE TABLE collections (
  collection_id SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name          VARCHAR(80) NOT NULL CHECK (length(trim(name)) > 0),
  created_at    TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE collection_items (
  collection_id  INT NOT NULL REFERENCES collections(collection_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  added_at       TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (collection_id, destination_id)
);

CREATE INDEX idx_dest_status_country ON destinations(status, country);
CREATE INDEX idx_images_dest   ON destination_images(destination_id);
CREATE INDEX idx_dtags_tag     ON destination_tags(tag_id);
CREATE INDEX idx_likes_dest    ON likes(destination_id);
CREATE INDEX idx_fav_dest      ON favorites(destination_id);
CREATE INDEX idx_reviews_dest  ON reviews(destination_id);
CREATE INDEX idx_visits_dest   ON visits(destination_id);
CREATE INDEX idx_collections_user ON collections(user_id);

CREATE VIEW destination_popularity AS
SELECT d.destination_id, d.name, d.country,
       COUNT(DISTINCT l.user_id)               AS likes,
       COUNT(DISTINCT f.user_id)               AS saves,
       COALESCE(ROUND(AVG(r.rating),2), 0)     AS avg_rating,
       COUNT(DISTINCT r.review_id)             AS review_count
FROM destinations d
LEFT JOIN likes l     ON l.destination_id = d.destination_id
LEFT JOIN favorites f ON f.destination_id = d.destination_id
LEFT JOIN reviews r   ON r.destination_id = d.destination_id
WHERE d.status = 'approved'
GROUP BY d.destination_id, d.name, d.country;
