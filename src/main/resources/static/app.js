const API = "/api";
const STOCK_MINIMO = 3;
let productosCache = [];
let carrito = [];
let categoriaActual = "";
let productoPendienteEliminarId = null;

const IMAGENES_CATEGORIA = {
    "Máscaras":     "/images/mascara_buceo_white_1796066591169.jpg",
    "Aletas":       "/images/aletas_buceo_white_1796066591093.jpg",
    "Trajes":       "/images/traje_neopreno_white_1796066591798.jpg",
    "Reguladores":  "/images/regulador_buceo_white_1796066592119.jpg",
    "Accesorios":   "/images/computadora_buceo_white_1796066593058.jpg"
};

document.addEventListener("DOMContentLoaded", () => {
    cargarProductos();
    cargarClientes();
    renderCarrito();

    const btnConfirmarEliminar = document.getElementById("btn-confirmar-eliminar");
    if (btnConfirmarEliminar) {
        btnConfirmarEliminar.addEventListener("click", confirmarEliminarProducto);
    }
});

function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

function notificar(mensaje) {
    document.getElementById("toast-mensaje").textContent = mensaje;
    const toast = new bootstrap.Toast(document.getElementById("liveToast"), { delay: 3000 });
    toast.show();
}

function cambiarVista(vista) {
    ["catalogo", "pedidos", "admin"].forEach(v => {
        document.getElementById(`vista-${v}`).classList.toggle("d-none", v !== vista);
        const btn = document.getElementById(`nav-${v}`);
        const btnM = document.getElementById(`nav-${v}-m`);
        [btn, btnM].forEach(b => b && b.classList.toggle("active", v === vista));
    });
    document.getElementById("hero-banner").classList.toggle("d-none", vista !== "catalogo");
    if (vista === "pedidos") cargarPedidos();
}

async function cargarProductos() {
    const url = categoriaActual
        ? `${API}/productos?categoria=${encodeURIComponent(categoriaActual)}`
        : `${API}/productos`;
    const res = await fetch(url);
    productosCache = await res.json();
    renderizarAlertaStock(productosCache);
    filtrarLocalmente();
}

function renderizarAlertaStock(lista) {
    const alertaEl = document.getElementById("alerta-stock-bajo");
    if (!alertaEl) return;

    const criticos = lista.filter(p => p.stock <= STOCK_MINIMO);
    if (criticos.length === 0) {
        alertaEl.className = "d-none";
        alertaEl.innerHTML = "";
        return;
    }

    const nombres = criticos
        .map(p => `${escapeHtml(p.nombre)} (${p.stock === 0 ? "agotado" : `${p.stock} u.`})`)
        .join(" · ");

    alertaEl.className = "low-stock-alert";
    alertaEl.innerHTML = `
        <i class="bi bi-exclamation-triangle-fill"></i>
        <div><strong>Stock bajo / reposición:</strong> ${nombres}</div>`;
}

function seleccionarCategoria(cat, btn) {
    categoriaActual = cat;
    document.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    cargarProductos();
}

function filtrarLocalmente() {
    const raw = document.getElementById("buscador-productos").value.trim().toLowerCase();
    const idQuery = raw.startsWith("#") ? raw.slice(1) : raw;

    const filtrados = productosCache.filter(p => {
        if (!raw) return true;
        const coincideId = /^\d+$/.test(idQuery) && String(p.id) === idQuery;
        return (
            coincideId ||
            p.nombre.toLowerCase().includes(raw) ||
            p.marca.toLowerCase().includes(raw) ||
            p.categoria.toLowerCase().includes(raw) ||
            (p.descripcion && p.descripcion.toLowerCase().includes(raw))
        );
    });
    renderizarProductos(filtrados);
}

function renderizarProductos(lista) {
    const grid = document.getElementById("grid-productos");

    if (lista.length === 0) {
        grid.innerHTML = `
            <div class="col-12">
                <div class="empty-state">
                    <p>No encontramos equipos con ese criterio.</p>
                    <p class="small mb-0">Probá con otra búsqueda por ID, nombre o marca.</p>
                </div>
            </div>`;
        return;
    }

    grid.innerHTML = lista.map(p => {
        const fallbackImg = IMAGENES_CATEGORIA[p.categoria] || IMAGENES_CATEGORIA["Accesorios"];
        const imgUrl = p.imagenUrl && p.imagenUrl.trim() ? p.imagenUrl.trim() : fallbackImg;
        const sinStock = p.stock === 0;
        const stockBajo = p.stock > 0 && p.stock <= STOCK_MINIMO;
        const stockClass = sinStock ? "is-out" : stockBajo ? "is-low" : "is-in";
        const stockLabel = sinStock
            ? "Agotado"
            : stockBajo
                ? `Stock bajo (${p.stock} u.)`
                : `${p.stock} en stock`;

        return `
            <div class="col-sm-6 col-lg-4">
                <article class="product-card">
                    <div class="product-img-wrap">
                        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.nombre)}" loading="lazy" referrerpolicy="no-referrer"
                             onerror="this.onerror=null;this.src='${fallbackImg}';">
                    </div>
                    <div class="product-info">
                        <div class="product-eyebrow">#${p.id} · ${escapeHtml(p.marca)} · ${escapeHtml(p.categoria)}</div>
                        <h3 class="product-name">${escapeHtml(p.nombre)}</h3>
                        ${p.descripcion ? `<p class="product-desc">${escapeHtml(p.descripcion)}</p>` : ""}
                        <div class="product-meta">
                            <span>Talle ${escapeHtml(p.talle)}</span>
                            <span class="${stockClass}">${stockLabel}</span>
                        </div>
                        <div class="product-footer">
                            <span class="product-price">$${p.precio.toLocaleString('es-AR')}</span>
                            <div class="product-actions">
                                <button class="btn-buy" ${sinStock ? 'disabled' : ''}
                                        data-action="add"
                                        data-id="${p.id}"
                                        data-nombre="${escapeHtml(p.nombre)}"
                                        data-precio="${p.precio}"
                                        data-stock="${p.stock}">
                                    Agregar
                                </button>
                                <button class="btn-edit" data-action="edit" data-id="${p.id}" title="Editar producto">
                                    <i class="bi bi-pencil"></i>
                                </button>
                                <button class="btn-delete" data-action="delete" data-id="${p.id}" title="Dar de baja">
                                    <i class="bi bi-x-lg"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </article>
            </div>`;
    }).join("");

    grid.querySelectorAll('[data-action="add"]').forEach(btn => {
        btn.addEventListener("click", () => {
            agregarCarrito(
                parseInt(btn.dataset.id),
                btn.dataset.nombre,
                parseFloat(btn.dataset.precio),
                parseInt(btn.dataset.stock)
            );
        });
    });
    grid.querySelectorAll('[data-action="edit"]').forEach(btn => {
        btn.addEventListener("click", () => abrirModalEditar(parseInt(btn.dataset.id)));
    });
    grid.querySelectorAll('[data-action="delete"]').forEach(btn => {
        btn.addEventListener("click", () => solicitarEliminarProducto(parseInt(btn.dataset.id)));
    });
}

async function crearProducto(e) {
    e.preventDefault();
    const nuevo = {
        nombre: document.getElementById("prod-nombre").value,
        marca: document.getElementById("prod-marca").value,
        categoria: document.getElementById("prod-categoria").value,
        talle: document.getElementById("prod-talle").value,
        descripcion: document.getElementById("prod-descripcion").value,
        imagenUrl: document.getElementById("prod-imagen").value,
        precio: parseFloat(document.getElementById("prod-precio").value),
        stock: parseInt(document.getElementById("prod-stock").value)
    };

    const res = await fetch(`${API}/productos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nuevo)
    });

    if (res.ok) {
        notificar("Producto agregado al catálogo.");
        document.getElementById("form-producto").reset();
        cargarProductos();
        cambiarVista("catalogo");
    } else {
        const err = await res.json().catch(() => ({}));
        notificar(err.error || "Revisá los datos del producto.");
    }
}

async function abrirModalEditar(id) {
    const res = await fetch(`${API}/productos/${id}`);
    if (!res.ok) {
        notificar("No se pudo cargar el producto.");
        return;
    }
    const p = await res.json();
    document.getElementById("edit-prod-id").value = p.id;
    document.getElementById("edit-prod-nombre").value = p.nombre || "";
    document.getElementById("edit-prod-marca").value = p.marca || "";
    document.getElementById("edit-prod-categoria").value = p.categoria || "Accesorios";
    document.getElementById("edit-prod-talle").value = p.talle || "";
    document.getElementById("edit-prod-precio").value = p.precio;
    document.getElementById("edit-prod-stock").value = p.stock;
    document.getElementById("edit-prod-descripcion").value = p.descripcion || "";
    document.getElementById("edit-prod-imagen").value = p.imagenUrl || "";

    new bootstrap.Modal(document.getElementById("modalEditarProducto")).show();
}

async function guardarEdicionProducto(e) {
    e.preventDefault();
    const id = document.getElementById("edit-prod-id").value;
    const actualizado = {
        nombre: document.getElementById("edit-prod-nombre").value,
        marca: document.getElementById("edit-prod-marca").value,
        categoria: document.getElementById("edit-prod-categoria").value,
        talle: document.getElementById("edit-prod-talle").value,
        descripcion: document.getElementById("edit-prod-descripcion").value,
        imagenUrl: document.getElementById("edit-prod-imagen").value,
        precio: parseFloat(document.getElementById("edit-prod-precio").value),
        stock: parseInt(document.getElementById("edit-prod-stock").value)
    };

    const res = await fetch(`${API}/productos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(actualizado)
    });

    if (res.ok) {
        bootstrap.Modal.getInstance(document.getElementById("modalEditarProducto"))?.hide();
        notificar("Producto actualizado.");
        cargarProductos();
    } else {
        const err = await res.json().catch(() => ({}));
        notificar(err.error || "No se pudo actualizar el producto.");
    }
}

function solicitarEliminarProducto(id) {
    const prod = productosCache.find(p => p.id === id);
    productoPendienteEliminarId = id;
    document.getElementById("eliminar-nombre-producto").textContent = prod
        ? `${prod.nombre} (#${prod.id})`
        : `Producto #${id}`;
    new bootstrap.Modal(document.getElementById("modalConfirmarEliminar")).show();
}

async function confirmarEliminarProducto() {
    if (productoPendienteEliminarId === null) return;
    const id = productoPendienteEliminarId;
    productoPendienteEliminarId = null;

    const res = await fetch(`${API}/productos/${id}`, { method: "DELETE" });
    bootstrap.Modal.getInstance(document.getElementById("modalConfirmarEliminar"))?.hide();
    if (res.ok) {
        notificar("Producto eliminado del inventario.");
        cargarProductos();
    } else {
        notificar("No se pudo eliminar el producto.");
    }
}

async function cargarClientes() {
    const res = await fetch(`${API}/clientes`);
    const clientes = await res.json();
    const opciones = clientes.map(c =>
        `<option value="${c.id}">${escapeHtml(c.nombre)} — ${escapeHtml(c.nivelCertificacion)}</option>`
    ).join("");

    document.getElementById("select-cliente").innerHTML = opciones;

    const filtroPedidos = document.getElementById("filtro-cliente-pedidos");
    if (filtroPedidos) {
        filtroPedidos.innerHTML = `<option value="">Todos los clientes</option>${opciones}`;
    }
}

function agregarCarrito(id, nombre, precio, stockMax) {
    const existente = carrito.find(item => item.id === id);
    if (existente) {
        if (existente.cantidad >= stockMax) {
            notificar("No hay más unidades disponibles.");
            return;
        }
        existente.cantidad++;
    } else {
        carrito.push({ id, nombre, precio, cantidad: 1, stockMax });
    }
    renderCarrito();
    notificar(`"${nombre}" agregado a tu carrito.`);
}

function cambiarCantidad(id, delta) {
    const item = carrito.find(i => i.id === id);
    if (!item) return;
    const nuevaCant = item.cantidad + delta;
    if (nuevaCant <= 0) {
        carrito = carrito.filter(i => i.id !== id);
    } else if (nuevaCant <= item.stockMax) {
        item.cantidad = nuevaCant;
    } else {
        notificar("No hay más unidades disponibles.");
    }
    renderCarrito();
}

function renderCarrito() {
    const lista = document.getElementById("lista-carrito");
    let total = 0;
    let unidades = 0;

    if (carrito.length === 0) {
        lista.innerHTML = `<div class="cart-empty">Tu carrito está vacío.</div>`;
    } else {
        lista.innerHTML = carrito.map(item => {
            total += item.precio * item.cantidad;
            unidades += item.cantidad;
            return `
                <div class="cart-item">
                    <div class="flex-grow-1" style="min-width:0;">
                        <div class="cart-item-name text-truncate">${escapeHtml(item.nombre)}</div>
                        <div class="cart-item-price">$${item.precio.toLocaleString('es-AR')} c/u</div>
                    </div>
                    <div class="cart-qty">
                        <button onclick="cambiarCantidad(${item.id}, -1)">−</button>
                        <span>${item.cantidad}</span>
                        <button onclick="cambiarCantidad(${item.id}, 1)">+</button>
                    </div>
                </div>`;
        }).join("");
    }

    document.getElementById("total-carrito").textContent = `$${total.toLocaleString('es-AR')}`;
    document.getElementById("contador-carrito").textContent = unidades;
}

async function confirmarPedido() {
    if (carrito.length === 0) {
        notificar("Tu carrito está vacío.");
        return;
    }

    const payload = {
        clienteId: parseInt(document.getElementById("select-cliente").value),
        items: carrito.map(i => ({ productoId: i.id, cantidad: i.cantidad }))
    };

    const res = await fetch(`${API}/pedidos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    if (res.ok) {
        carrito = [];
        renderCarrito();
        cargarProductos();
        bootstrap.Offcanvas.getInstance(document.getElementById("offcanvasCarrito"))?.hide();
        notificar("Pedido registrado.");
    } else {
        const err = await res.json().catch(() => ({}));
        notificar(err.error || "No se pudo procesar el pedido.");
    }
}

function claseBadgeEstado(estado) {
    if (estado === "CANCELADO") return "badge-anulado";
    if (estado === "PENDIENTE" || estado === "ENVIADO") return "badge-pendiente";
    return "badge-pagado";
}

async function cargarPedidos() {
    const filtroCliente = document.getElementById("filtro-cliente-pedidos")?.value;
    const url = filtroCliente
        ? `${API}/clientes/${encodeURIComponent(filtroCliente)}/pedidos`
        : `${API}/pedidos`;
    const res = await fetch(url);
    const pedidos = await res.json();
    const tbody = document.getElementById("tabla-pedidos");

    const estados = ["PENDIENTE", "CONFIRMADO", "PAGADO", "ENVIADO", "ENTREGADO"];

    tbody.innerHTML = pedidos.map(p => `
        <tr>
            <td class="fw-semibold" style="font-family:'Fraunces',serif;">#${String(p.id).padStart(4, '0')}</td>
            <td>
                <div class="fw-medium">${escapeHtml(p.cliente.nombre)}</div>
                <div class="text-muted small">${escapeHtml(p.cliente.nivelCertificacion)}</div>
            </td>
            <td class="small">${p.detalles.map(d => `${d.cantidad}× ${escapeHtml(d.producto.nombre)}`).join("<br>")}</td>
            <td class="fw-semibold">$${p.total.toLocaleString('es-AR')}</td>
            <td>
                ${p.estado === 'CANCELADO'
                    ? `<span class="badge-estado badge-anulado">CANCELADO</span>`
                    : `<select class="form-select form-select-sm" style="width:auto;min-width:130px;font-size:0.78rem;"
                               onchange="cambiarEstadoPedido(${p.id}, this.value)">
                           ${estados.map(e => `<option value="${e}" ${p.estado === e ? 'selected' : ''}>${e}</option>`).join("")}
                       </select>`}
            </td>
            <td class="text-end">
                ${p.estado !== 'CANCELADO'
                    ? `<button class="btn btn-sm btn-outline-danger" style="border-radius:4px;font-size:0.78rem;" onclick="cancelarPedido(${p.id})">Anular</button>`
                    : `<span class="text-muted small">—</span>`}
            </td>
        </tr>
    `).join("") || `<tr><td colspan="6" class="text-center text-muted py-4">Aún no hay pedidos registrados.</td></tr>`;
}

async function cambiarEstadoPedido(id, nuevoEstado) {
    const res = await fetch(`${API}/pedidos/${id}/estado?estado=${encodeURIComponent(nuevoEstado)}`, {
        method: "PATCH"
    });
    if (res.ok) {
        notificar(`Pedido #${id} actualizado a ${nuevoEstado}.`);
        cargarPedidos();
    } else {
        const err = await res.json().catch(() => ({}));
        notificar(err.error || "No se pudo actualizar el estado.");
        cargarPedidos();
    }
}

async function cancelarPedido(id) {
    const res = await fetch(`${API}/pedidos/${id}/cancelar`, { method: "PATCH" });
    if (res.ok) {
        notificar("Pedido anulado. El stock volvió al inventario.");
        cargarPedidos();
        cargarProductos();
    }
}