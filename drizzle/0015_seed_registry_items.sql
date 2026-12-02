-- Draft registry items. Each row is added only when no row with that name or title exists.

INSERT INTO categories (name, emoji, sort)
SELECT 'Clothes', '👕', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Clothes');

INSERT INTO categories (name, emoji, sort)
SELECT 'Sleep', '😴', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Sleep');

INSERT INTO categories (name, emoji, sort)
SELECT 'Feeding', '🍼', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Feeding');

INSERT INTO categories (name, emoji, sort)
SELECT 'Bath & care', '🛁', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Bath & care');

INSERT INTO categories (name, emoji, sort)
SELECT 'Nappy changing', '🧷', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Nappy changing');

INSERT INTO categories (name, emoji, sort)
SELECT 'Out & about', '🚗', COALESCE((SELECT MAX(sort) FROM categories), 0) + 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Out & about');

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Clothes 0–3 months', 'Vests, babygrows and sleepsuits.', '👶', 4, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Clothes' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Clothes 0–3 months')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Clothes 3–6 months', 'Vests, babygrows and sleepsuits.', '👕', 4, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Clothes' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Clothes 3–6 months')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Clothes 6–12 months', 'Vests, babygrows and sleepsuits.', '👖', 4, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Clothes' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Clothes 6–12 months')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Swaddle wraps', 'Soft, breathable swaddle wraps or blankets.', '🧣', 3, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Sleep' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Swaddle wraps')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Baby blankets', '', '🛏️', 3, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Sleep' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby blankets')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'fund', 'draft', c.id, 'Cot, mattress or bedside bassinet', 'Chip in towards a safe place for baby to sleep.', '🛏️', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Sleep' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Cot, mattress or bedside bassinet')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Starter bottle set', 'A starter set or a few baby bottles.', '🍼', 2, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Feeding' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Starter bottle set')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Burp cloths', '', '🧺', 3, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Feeding' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Burp cloths')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Bibs', '', '🥣', 3, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Feeding' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Bibs')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Steam steriliser', 'For bottles and dummies.', '♨️', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Feeding' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Steam steriliser')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Baby bath', '', '🛁', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Bath & care' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby bath')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Bum cream', '', '🧴', 3, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Bath & care' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Bum cream')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Baby shampoo', '', '🧴', 2, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Bath & care' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby shampoo')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Baby body wash', '', '🫧', 2, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Bath & care' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby body wash')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Electric nail buffer', 'A gentle electric buffer for tiny nails.', '💅', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Bath & care' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Electric nail buffer')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Nappies', 'Newborn and size 1.', '🧷', 10, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Nappy changing' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Nappies')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'gift', 'draft', c.id, 'Baby wipes', 'Fragrance-free, please.', '🧻', 10, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Nappy changing' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby wipes')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'fund', 'draft', c.id, 'Car seat', 'Chip in towards an infant car seat.', '🚗', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Out & about' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Car seat')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'fund', 'draft', c.id, 'Baby carrier', 'Chip in towards a baby carrier.', '🤱', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Out & about' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Baby carrier')
ORDER BY c.id
LIMIT 1;

INSERT INTO items (type, status, category_id, title, note, emoji, qty, sort)
SELECT 'fund', 'draft', c.id, 'Pram', 'Chip in towards a pram.', '👶', 1, COALESCE((SELECT MAX(i.sort) FROM items i WHERE i.category_id = c.id), 0) + 1
FROM categories c
WHERE c.name = 'Out & about' AND NOT EXISTS (SELECT 1 FROM items WHERE title = 'Pram')
ORDER BY c.id
LIMIT 1;
