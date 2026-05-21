const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { stmts } = require('../db');

const router = express.Router();

const uploadsDir = path.join(__dirname, '..', 'uploads');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  },
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 jpg、png、gif、webp、bmp 格式'));
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 },
});

// GET /api/products?q=keyword — 搜索/列出商品
router.get('/', (req, res) => {
  const q = req.query.q || '';
  const products = stmts.searchProducts.all(`%${q}%`);
  res.json(products);
});

// GET /api/products/:id — 单个商品详情
router.get('/:id', (req, res) => {
  const product = stmts.getProduct.get(req.params.id);
  if (!product) return res.status(404).json({ error: '商品不存在' });
  const images = stmts.getImages.all(req.params.id);
  res.json({ ...product, images });
});

// POST /api/products — 创建商品（含图片）
router.post('/', upload.array('images', 10), (req, res) => {
  const { name, description } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: '商品名称不能为空' });
  }
  try {
    const result = stmts.insertProduct.run({ name: name.trim(), description: description || '' });
    const productId = result.lastInsertRowid;
    if (req.files && req.files.length > 0) {
      const insertMany = req.files.map((f) =>
        stmts.insertImage.run({ product_id: productId, filename: f.filename, original_name: f.originalname })
      );
    }
    const product = stmts.getProduct.get(productId);
    const images = stmts.getImages.all(productId);
    res.status(201).json({ ...product, images });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: '商品名称已存在' });
    }
    throw err;
  }
});

// PUT /api/products/:id — 修改商品
router.put('/:id', (req, res) => {
  const { name, description } = req.body;
  const product = stmts.getProduct.get(req.params.id);
  if (!product) return res.status(404).json({ error: '商品不存在' });
  if (!name || !name.trim()) {
    return res.status(400).json({ error: '商品名称不能为空' });
  }
  try {
    stmts.updateProduct.run({ id: Number(req.params.id), name: name.trim(), description: description || '' });
    const updated = stmts.getProduct.get(req.params.id);
    const images = stmts.getImages.all(req.params.id);
    res.json({ ...updated, images });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: '商品名称已存在' });
    }
    throw err;
  }
});

// DELETE /api/products/:id — 删除商品
router.delete('/:id', (req, res) => {
  const product = stmts.getProduct.get(req.params.id);
  if (!product) return res.status(404).json({ error: '商品不存在' });
  const images = stmts.getImages.all(req.params.id);
  images.forEach((img) => {
    const filePath = path.join(uploadsDir, img.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  });
  stmts.deleteProduct.run(req.params.id);
  res.json({ success: true });
});

// POST /api/products/:id/images — 追加图片
router.post('/:id/images', upload.array('images', 10), (req, res) => {
  const product = stmts.getProduct.get(req.params.id);
  if (!product) return res.status(404).json({ error: '商品不存在' });
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: '请选择图片' });
  }
  req.files.forEach((f) =>
    stmts.insertImage.run({ product_id: Number(req.params.id), filename: f.filename, original_name: f.originalname })
  );
  const images = stmts.getImages.all(req.params.id);
  res.json({ ...product, images });
});

// DELETE /api/images/:id — 删除单张图片
router.delete('/images/:id', (req, res) => {
  const image = stmts.getImage.get(req.params.id);
  if (!image) return res.status(404).json({ error: '图片不存在' });
  const filePath = path.join(uploadsDir, image.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  stmts.deleteImage.run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
