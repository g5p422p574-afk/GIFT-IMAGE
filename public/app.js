const BASE = window.BASE || '';
const API = BASE + '/api/products';

// ====== State ======
let products = [];
let selectedFiles = [];
let existingImages = [];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|bmp|mp4|webm|ogg|mov)$/i;

// ====== DOM refs ======
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const productList = $('#productList');
const emptyState = $('#emptyState');
const searchInput = $('#searchInput');
const searchClear = $('#searchClear');
const formModal = $('#formModal');
const productForm = $('#productForm');
const previewGrid = $('#previewGrid');
const uploadPlaceholder = $('#uploadPlaceholder');
const fileInput = $('#fileInput');
const uploadArea = $('#uploadArea');
const imageViewer = $('#imageViewer');

// ====== Toast ======
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2000);
}

// ====== Confirm ======
function confirm(msg) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-box">
        <p>${msg}</p>
        <div class="confirm-actions">
          <button class="btn-secondary cancel">取消</button>
          <button class="btn-danger ok">确认删除</button>
        </div>
      </div>
    `;
    overlay.querySelector('.cancel').onclick = () => { overlay.remove(); resolve(false); };
    overlay.querySelector('.ok').onclick = () => { overlay.remove(); resolve(true); };
    overlay.addEventListener('click', (e) => { if (e.target === overlay) { overlay.remove(); resolve(false); } });
    document.body.appendChild(overlay);
  });
}

// ====== API calls ======
async function fetchProducts(q = '') {
  const res = await fetch(`${API}?q=${encodeURIComponent(q)}`);
  products = await res.json();
  renderProductList();
}

async function getProduct(id) {
  const res = await fetch(`${API}/${id}`);
  return res.json();
}

async function createProduct(formData) {
  const res = await fetch(API, { method: 'POST', body: formData });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error);
  }
  return res.json();
}

async function updateProduct(id, formData) {
  const res = await fetch(`${API}/${id}`, { method: 'PUT', body: formData });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error);
  }
  return res.json();
}

async function deleteProduct(id) {
  await fetch(`${API}/${id}`, { method: 'DELETE' });
}

async function addImages(productId, formData) {
  const res = await fetch(`${API}/${productId}/images`, { method: 'POST', body: formData });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || '上传失败');
  }
  return res.json();
}

async function deleteImage(imageId) {
  await fetch(`${API}/images/${imageId}`, { method: 'DELETE' });
}

// ====== Render Product List ======
function renderProductList() {
  if (products.length === 0) {
    productList.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';
  productList.innerHTML = products
    .map(
      (p) => `
    <div class="product-card" data-id="${p.id}">
      ${p.cover_image
        ? `<img class="card-img" src="${BASE}/uploads/${p.cover_image}" alt="${escHtml(p.name)}" loading="lazy">`
        : `<div class="card-img-placeholder">📷</div>`
      }
      <div class="card-body">
        <div class="card-name">${escHtml(p.name)}</div>
        <div class="card-meta">${p.image_count || 0} 张图片</div>
      </div>
    </div>`
    )
    .join('');

  productList.querySelectorAll('.product-card').forEach((card) => {
    card.addEventListener('click', () => showDetail(card.dataset.id));
  });
}

function escHtml(s) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(s).replace(/[&<>"']/g, (c) => map[c]);
}

function isVideo(media) {
  return media && (media.media_type === 'video' || (media.type && media.type.startsWith('video/')));
}

function isAllowedMedia(file) {
  return (file.type.startsWith('image/') || file.type.startsWith('video/')) && ALLOWED_EXTENSIONS.test(file.name);
}

function mediaThumbHtml(media, src, attrs = '') {
  if (isVideo(media)) {
    return `<video src="${src}" muted playsinline preload="metadata" ${attrs}></video><span class="video-badge">Video</span>`;
  }
  return `<img src="${src}" alt="" ${attrs}>`;
}

// ====== Search ======
let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = searchInput.value.trim();
  searchClear.style.display = q ? 'block' : 'none';
  searchTimer = setTimeout(() => fetchProducts(q), 300);
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchClear.style.display = 'none';
  fetchProducts();
});

// ====== Form Modal ======
function openFormModal(product = null) {
  selectedFiles = [];
  existingImages = product ? product.images || [] : [];
  productForm.reset();
  $('#formId').value = product ? product.id : '';
  $('#formName').value = product ? product.name : '';
  $('#formDesc').value = product ? (product.description || '') : '';
  $('#formTitle').textContent = product ? '编辑商品' : '添加商品';
  renderPreviews();
  formModal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function closeFormModal() {
  formModal.style.display = 'none';
  document.body.style.overflow = '';
  selectedFiles = [];
  existingImages = [];
}

$('#btnAdd').addEventListener('click', () => openFormModal());

formModal.querySelector('.modal-backdrop').addEventListener('click', closeFormModal);
formModal.querySelector('.modal-close').addEventListener('click', closeFormModal);

// ====== File Upload Handling ======
uploadPlaceholder.addEventListener('click', () => fileInput.click());
uploadArea.addEventListener('click', (e) => {
  if (e.target === uploadArea) fileInput.click();
});

fileInput.addEventListener('change', () => {
  addFiles(fileInput.files);
  fileInput.value = '';
});

uploadArea.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => {
  uploadArea.classList.remove('drag-over');
});

uploadArea.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadArea.classList.remove('drag-over');
  addFiles(e.dataTransfer.files);
});

function addFiles(files) {
  for (const f of files) {
    if (!isAllowedMedia(f)) {
      toast('仅支持图片或视频文件');
      continue;
    }
    if (f.size > MAX_FILE_SIZE) {
      toast('文件大小不能超过 5MB');
      continue;
    }
    if (selectedFiles.length + existingImages.length >= 10) {
      toast('最多10个附件');
      break;
    }
    selectedFiles.push(f);
  }
  renderPreviews();
}

function removeSelectedFile(index) {
  selectedFiles.splice(index, 1);
  renderPreviews();
}

async function removeExistingImage(imageId) {
  if (!(await confirm('确定删除这张图片？'))) return;
  await deleteImage(imageId);
  existingImages = existingImages.filter((img) => img.id !== imageId);
  renderPreviews();
}

function renderPreviews() {
  const total = selectedFiles.length + existingImages.length;
  $('#imageCount').textContent = `(${total}/10)`;
  uploadPlaceholder.style.display = total === 0 ? 'flex' : 'none';

  let html = '';
  for (const img of existingImages) {
    html += `
      <div class="preview-item">
        ${mediaThumbHtml(img, `${BASE}/uploads/${img.filename}`)}
        <button class="preview-remove" data-action="existing" data-id="${img.id}">✕</button>
      </div>`;
  }
  for (let i = 0; i < selectedFiles.length; i++) {
    const url = URL.createObjectURL(selectedFiles[i]);
    html += `
      <div class="preview-item">
        ${mediaThumbHtml(selectedFiles[i], url)}
        <button class="preview-remove" data-action="new" data-index="${i}">✕</button>
      </div>`;
  }
  previewGrid.innerHTML = html;

  previewGrid.querySelectorAll('.preview-remove').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.dataset.action === 'new') {
        removeSelectedFile(Number(btn.dataset.index));
      } else {
        removeExistingImage(Number(btn.dataset.id));
      }
    });
  });
}

// ====== Form Submit ======
productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#formId').value;
  const name = $('#formName').value.trim();
  const desc = $('#formDesc').value.trim();

  if (!name) return toast('请输入商品名称');

  const formData = new FormData();
  formData.append('name', name);
  formData.append('description', desc);
  for (const f of selectedFiles) {
    formData.append('images', f);
  }

  try {
    if (id) {
      // Check if name was the only change without new images
      if (selectedFiles.length === 0) {
        // Use plain JSON for text-only updates
        await fetch(`${API}/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, description: desc }),
        }).then((r) => { if (!r.ok) return r.json().then((e) => { throw new Error(e.error); }); return r.json(); });
      } else {
        await updateProduct(id, formData);
      }
    } else {
      await createProduct(formData);
    }
    closeFormModal();
    fetchProducts(searchInput.value.trim());
    toast(id ? '修改成功' : '添加成功');
  } catch (err) {
    toast(err.message);
  }
});

// ====== Product Detail Modal ======
let detailProduct = null;

function appendValidFiles(formData, files) {
  let count = 0;
  for (const f of files) {
    if (!isAllowedMedia(f)) {
      toast('仅支持图片或视频文件');
      continue;
    }
    if (f.size > MAX_FILE_SIZE) {
      toast('文件大小不能超过 5MB');
      continue;
    }
    formData.append('images', f);
    count++;
  }
  return count;
}

async function showDetail(id) {
  detailProduct = await getProduct(id);
  const modal = document.createElement('div');
  modal.className = 'modal detail-modal';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content">
      <div class="modal-header">
        <h2>商品详情</h2>
        <button class="btn-icon close-detail">✕</button>
      </div>
      <div class="detail-info">
        <div class="detail-name">${escHtml(detailProduct.name)}</div>
        ${detailProduct.description ? `<div class="detail-desc">${escHtml(detailProduct.description)}</div>` : ''}
        <div class="detail-time">更新于 ${formatDate(detailProduct.updated_at)}</div>
      </div>
      <div class="detail-gallery" id="detailGallery">
        ${detailProduct.images.length === 0 ? '<p style="color:var(--text-secondary);font-size:0.85rem;">暂无附件</p>' : ''}
        ${detailProduct.images.map((img, i) => `
          <div class="detail-media" data-index="${i}">
            ${mediaThumbHtml(img, `${BASE}/uploads/${img.filename}`)}
          </div>
        `).join('')}
      </div>
      <div class="detail-add-images">
        <div class="upload-area" id="detailUploadArea">
          <input type="file" id="detailFileInput" accept="image/*,video/*" multiple style="display:none">
          <div class="upload-placeholder" id="detailUploadPlaceholder">
            <span>+ 追加图片/视频</span>
          </div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="btn-primary edit-detail">编辑</button>
        <button class="btn-danger delete-detail">删除商品</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';

  const close = () => { modal.remove(); document.body.style.overflow = ''; };
  modal.querySelector('.modal-backdrop').addEventListener('click', close);
  modal.querySelector('.close-detail').addEventListener('click', close);

  modal.querySelector('.edit-detail').addEventListener('click', () => {
    modal.remove();
    document.body.style.overflow = '';
    openFormModal(detailProduct);
  });

  modal.querySelector('.delete-detail').addEventListener('click', async () => {
    if (!(await confirm('确定删除该商品及其所有图片？此操作不可恢复。'))) return;
    await deleteProduct(detailProduct.id);
    modal.remove();
    document.body.style.overflow = '';
    fetchProducts(searchInput.value.trim());
    toast('已删除');
  });

  // Gallery click → open viewer
  modal.querySelectorAll('#detailGallery .detail-media').forEach((item) => {
    item.addEventListener('click', () => {
      openImageViewer(detailProduct.images, Number(item.dataset.index));
    });
  });

  // Upload more images
  const duArea = modal.querySelector('#detailUploadArea');
  const duInput = modal.querySelector('#detailFileInput');
  const duPlaceholder = modal.querySelector('#detailUploadPlaceholder');

  duPlaceholder.addEventListener('click', () => duInput.click());
  duArea.addEventListener('dragover', (e) => { e.preventDefault(); duArea.style.borderColor = 'var(--primary)'; });
  duArea.addEventListener('dragleave', () => { duArea.style.borderColor = ''; });
  duArea.addEventListener('drop', async (e) => {
    e.preventDefault();
    duArea.style.borderColor = '';
    const fd = new FormData();
    if (appendValidFiles(fd, e.dataTransfer.files) === 0) return;
    await addImages(detailProduct.id, fd);
    modal.remove();
    document.body.style.overflow = '';
    showDetail(detailProduct.id);
    fetchProducts(searchInput.value.trim());
    toast('附件已添加');
  });
  duInput.addEventListener('change', async () => {
    const fd = new FormData();
    if (appendValidFiles(fd, duInput.files) === 0) return;
    await addImages(detailProduct.id, fd);
    modal.remove();
    document.body.style.overflow = '';
    showDetail(detailProduct.id);
    fetchProducts(searchInput.value.trim());
    toast('附件已添加');
  });
}

// ====== Image Viewer ======
let viewerImages = [];
let viewerIndex = 0;
let viewerStartX = 0;

function openImageViewer(images, index) {
  viewerImages = images;
  viewerIndex = index;
  showViewerImage();
  imageViewer.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function closeImageViewer() {
  imageViewer.style.display = 'none';
  document.body.style.overflow = '';
}

function showViewerImage() {
  const img = viewerImages[viewerIndex];
  const src = `${BASE}/uploads/${img.filename}`;
  $('#viewerMedia').innerHTML = isVideo(img)
    ? `<video src="${src}" controls autoplay playsinline></video>`
    : `<img src="${src}" alt="">`;
  $('#viewerCounter').textContent = `${viewerIndex + 1} / ${viewerImages.length}`;
  $('.viewer-prev').style.display = viewerImages.length > 1 ? '' : 'none';
  $('.viewer-next').style.display = viewerImages.length > 1 ? '' : 'none';
}

imageViewer.querySelector('.viewer-close').addEventListener('click', closeImageViewer);
imageViewer.querySelector('.viewer-backdrop').addEventListener('click', closeImageViewer);

$('.viewer-prev').addEventListener('click', (e) => {
  e.stopPropagation();
  viewerIndex = (viewerIndex - 1 + viewerImages.length) % viewerImages.length;
  showViewerImage();
});

$('.viewer-next').addEventListener('click', (e) => {
  e.stopPropagation();
  viewerIndex = (viewerIndex + 1) % viewerImages.length;
  showViewerImage();
});

// Touch swipe
imageViewer.addEventListener('touchstart', (e) => {
  viewerStartX = e.touches[0].clientX;
});

imageViewer.addEventListener('touchend', (e) => {
  const dx = e.changedTouches[0].clientX - viewerStartX;
  if (Math.abs(dx) < 50) return;
  if (dx < 0) {
    viewerIndex = (viewerIndex + 1) % viewerImages.length;
  } else {
    viewerIndex = (viewerIndex - 1 + viewerImages.length) % viewerImages.length;
  }
  showViewerImage();
});

// Keyboard
document.addEventListener('keydown', (e) => {
  if (imageViewer.style.display !== 'flex') return;
  if (e.key === 'Escape') closeImageViewer();
  if (e.key === 'ArrowLeft') { viewerIndex = (viewerIndex - 1 + viewerImages.length) % viewerImages.length; showViewerImage(); }
  if (e.key === 'ArrowRight') { viewerIndex = (viewerIndex + 1) % viewerImages.length; showViewerImage(); }
});

// ====== Helpers ======
function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'Z');
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

// ====== Init ======
fetchProducts();
