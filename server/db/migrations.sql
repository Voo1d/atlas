-- Idempotent upgrades for databases created with an older schema.sql. Safe to run on every start.
ALTER TABLE destinations       ADD COLUMN IF NOT EXISTS elevation_m INT CHECK (elevation_m BETWEEN -500 AND 9000);
ALTER TABLE destination_images ADD COLUMN IF NOT EXISTS credit TEXT;
ALTER TABLE destination_images ADD COLUMN IF NOT EXISTS license VARCHAR(60);
ALTER TABLE destination_images ADD COLUMN IF NOT EXISTS source_url TEXT;

CREATE TABLE IF NOT EXISTS destination_best_months (
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  month          SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  PRIMARY KEY (destination_id, month)
);
CREATE TABLE IF NOT EXISTS visits (
  user_id        INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  visited_at     TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);
CREATE TABLE IF NOT EXISTS collections (
  collection_id SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name          VARCHAR(80) NOT NULL CHECK (length(trim(name)) > 0),
  created_at    TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS collection_items (
  collection_id  INT NOT NULL REFERENCES collections(collection_id) ON DELETE CASCADE,
  destination_id INT NOT NULL REFERENCES destinations(destination_id) ON DELETE CASCADE,
  added_at       TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (collection_id, destination_id)
);
CREATE INDEX IF NOT EXISTS idx_visits_dest ON visits(destination_id);
CREATE INDEX IF NOT EXISTS idx_collections_user ON collections(user_id);

-- Primary display category: one flagged tag per destination (fact about the destination-tag pair, so 3NF holds).
ALTER TABLE destination_tags ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS uq_destination_primary_tag ON destination_tags(destination_id) WHERE is_primary;
-- Data audit (Dec 2026): places whose fallback category misrepresented them, e.g. Geiranger is a fjord, not a waterfall.
UPDATE destination_tags dt SET is_primary = false
  FROM destinations d WHERE d.destination_id = dt.destination_id AND dt.is_primary
   AND d.name IN ('Geiranger Fjord','Milford Sound','Yosemite Valley','Everest Base Camp','Denali','Fairy Meadows','Altai Mountains',
                  'Drakensberg Amphitheatre','Jiuzhaigou Valley','Plitvice Lakes','Skaftafell','Sigiriya','Lofoten Islands',
                  'Lencois Maranhenses','Yakushima','Socotra Dragon Blood Trees','Cappadocia','Uluru','Cliffs of Moher','Preikestolen','Phong Nha Caves');
UPDATE destination_tags dt SET is_primary = true
  FROM destinations d, tags t, (VALUES
    ('Geiranger Fjord','fjord'), ('Milford Sound','fjord'), ('Yosemite Valley','mountain'), ('Everest Base Camp','mountain'),
    ('Denali','mountain'), ('Fairy Meadows','mountain'), ('Altai Mountains','mountain'), ('Drakensberg Amphitheatre','mountain'),
    ('Jiuzhaigou Valley','lake'), ('Plitvice Lakes','lake'), ('Skaftafell','glacier'), ('Sigiriya','geology'),
    ('Lofoten Islands','island'), ('Lencois Maranhenses','desert'), ('Yakushima','forest'), ('Socotra Dragon Blood Trees','forest'),
    ('Cappadocia','geology'), ('Uluru','geology'), ('Cliffs of Moher','cliff'), ('Preikestolen','cliff'), ('Phong Nha Caves','geology')
  ) AS v(place, tag)
  WHERE d.name = v.place AND t.name = v.tag AND dt.destination_id = d.destination_id AND dt.tag_id = t.tag_id;
