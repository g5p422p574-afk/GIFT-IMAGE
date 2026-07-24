const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'data.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    media_type TEXT NOT NULL DEFAULT 'image',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );
`);

const imageColumns = db.prepare('PRAGMA table_info(images)').all().map((col) => col.name);
if (!imageColumns.includes('media_type')) {
  db.exec("ALTER TABLE images ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image'");
}

const stmts = {
  searchProducts: db.prepare(`
    SELECT p.*,
      (SELECT filename FROM images WHERE product_id = p.id AND media_type = 'image' ORDER BY id ASC LIMIT 1) AS cover_image,
      (SELECT media_type FROM images WHERE product_id = p.id AND media_type = 'image' ORDER BY id ASC LIMIT 1) AS cover_media_type,
      (SELECT COUNT(*) FROM images WHERE product_id = p.id) AS image_count
    FROM products p
    WHERE p.name LIKE ?
    ORDER BY p.updated_at DESC
  `),

  getProduct: db.prepare('SELECT * FROM products WHERE id = ?'),

  getImages: db.prepare('SELECT * FROM images WHERE product_id = ? ORDER BY id ASC'),

  insertProduct: db.prepare(`
    INSERT INTO products (name, description) VALUES (@name, @description)
  `),

  updateProduct: db.prepare(`
    UPDATE products SET name = @name, description = @description, updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  deleteProduct: db.prepare('DELETE FROM products WHERE id = ?'),

  insertImage: db.prepare(`
    INSERT INTO images (product_id, filename, original_name, media_type)
    VALUES (@product_id, @filename, @original_name, @media_type)
  `),

  getImage: db.prepare('SELECT * FROM images WHERE id = ?'),

  deleteImage: db.prepare('DELETE FROM images WHERE id = ?'),

  deleteImagesByProduct: db.prepare('DELETE FROM images WHERE product_id = ?'),
};

module.exports = { db, stmts };
