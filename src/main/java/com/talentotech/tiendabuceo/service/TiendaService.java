package com.talentotech.tiendabuceo.service;

import com.talentotech.tiendabuceo.dto.PedidoRequestDTO;
import com.talentotech.tiendabuceo.exception.ProductoDuplicadoException;
import com.talentotech.tiendabuceo.exception.RecursoNoEncontradoException;
import com.talentotech.tiendabuceo.exception.StockInsuficienteException;
import com.talentotech.tiendabuceo.model.*;
import com.talentotech.tiendabuceo.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

@Service
@RequiredArgsConstructor
public class TiendaService {

    private static final Set<String> ESTADOS_VALIDOS = Set.of(
            "PENDIENTE", "CONFIRMADO", "PAGADO", "ENVIADO", "ENTREGADO", "CANCELADO"
    );

    private final ProductoRepository productoRepo;
    private final ClienteRepository clienteRepo;
    private final PedidoRepository pedidoRepo;

    // --- PRODUCTOS ---
    public List<Producto> listarProductos(String categoria) {
        if (categoria != null && !categoria.isBlank()) {
            return productoRepo.findByCategoriaIgnoreCase(categoria);
        }
        return productoRepo.findAll();
    }

    public Producto buscarProductoPorId(Long id) {
        return productoRepo.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + id));
    }

    public Producto guardarProducto(Producto p) {
        if (productoRepo.existsByNombreIgnoreCaseAndMarcaIgnoreCase(p.getNombre(), p.getMarca())) {
            throw new ProductoDuplicadoException(
                    "Ya existe un producto con el nombre '" + p.getNombre() + "' y marca '" + p.getMarca() + "'"
            );
        }
        return productoRepo.save(p);
    }

    public Producto actualizarProducto(Long id, Producto datos) {
        Producto p = buscarProductoPorId(id);
        if (productoRepo.existsByNombreIgnoreCaseAndMarcaIgnoreCaseAndIdNot(datos.getNombre(), datos.getMarca(), id)) {
            throw new ProductoDuplicadoException(
                    "Ya existe otro producto con el nombre '" + datos.getNombre() + "' y marca '" + datos.getMarca() + "'"
            );
        }
        p.setNombre(datos.getNombre());
        p.setMarca(datos.getMarca());
        p.setCategoria(datos.getCategoria());
        p.setTalle(datos.getTalle());
        p.setDescripcion(datos.getDescripcion());
        p.setImagenUrl(datos.getImagenUrl());
        p.setPrecio(datos.getPrecio());
        p.setStock(datos.getStock());
        return productoRepo.save(p);
    }

    public Producto actualizarStock(Long id, Integer nuevoStock) {
        if (nuevoStock == null || nuevoStock < 0) {
            throw new IllegalArgumentException("El stock no puede ser negativo");
        }
        Producto p = buscarProductoPorId(id);
        p.setStock(nuevoStock);
        return productoRepo.save(p);
    }

    public void eliminarProducto(Long id) {
        Producto p = buscarProductoPorId(id);
        productoRepo.delete(p);
    }

    // --- CLIENTES ---
    public List<Cliente> listarClientes() {
        return clienteRepo.findAll();
    }

    public Cliente guardarCliente(Cliente c) {
        return clienteRepo.save(c);
    }

    // --- PEDIDOS ---
    @Transactional
    public Pedido crearPedido(PedidoRequestDTO request) {
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("El carrito está vacío");
        }

        Cliente cliente = clienteRepo.findById(request.getClienteId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Cliente no encontrado con ID: " + request.getClienteId()));

        // 1. Validar cantidades y consolidar ítems repetidos ordenados por ID (evita deadlocks)
        Map<Long, Integer> cantidadesPorProducto = new TreeMap<>();
        for (PedidoRequestDTO.ItemDTO item : request.getItems()) {
            if (item.getProductoId() == null) {
                throw new IllegalArgumentException("El ID del producto es obligatorio");
            }
            if (item.getCantidad() == null || item.getCantidad() <= 0) {
                throw new IllegalArgumentException("La cantidad debe ser mayor a 0");
            }
            cantidadesPorProducto.merge(item.getProductoId(), item.getCantidad(), Integer::sum);
        }

        // 2. Bloquear filas en MySQL (SELECT ... FOR UPDATE) y validar todo el carrito antes de descontar
        Map<Long, Producto> productosBloqueados = new LinkedHashMap<>();
        for (Map.Entry<Long, Integer> entry : cantidadesPorProducto.entrySet()) {
            Long productoId = entry.getKey();
            Integer cantidadTotal = entry.getValue();

            Producto prod = productoRepo.findByIdForUpdate(productoId)
                    .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + productoId));

            if (prod.getStock() < cantidadTotal) {
                throw new StockInsuficienteException(
                        "Stock insuficiente para: " + prod.getNombre() + " (Disponible: " + prod.getStock() + ")"
                );
            }
            productosBloqueados.put(productoId, prod);
        }

        // 3. Descontar stock y construir el pedido una vez validado todo el carrito
        Pedido pedido = Pedido.builder()
                .cliente(cliente)
                .fecha(LocalDateTime.now())
                .estado("PENDIENTE")
                .total(0.0)
                .build();

        double totalAcumulado = 0.0;
        List<DetallePedido> detalles = new ArrayList<>();

        for (Map.Entry<Long, Integer> entry : cantidadesPorProducto.entrySet()) {
            Producto prod = productosBloqueados.get(entry.getKey());
            int cantidad = entry.getValue();

            prod.setStock(prod.getStock() - cantidad);
            productoRepo.save(prod);

            DetallePedido detalle = DetallePedido.builder()
                    .pedido(pedido)
                    .producto(prod)
                    .cantidad(cantidad)
                    .precioUnitario(prod.getPrecio())
                    .build();

            detalles.add(detalle);
            totalAcumulado += prod.getPrecio() * cantidad;
        }

        pedido.setDetalles(detalles);
        pedido.setTotal(totalAcumulado);
        return pedidoRepo.save(pedido);
    }

    public List<Pedido> listarPedidos() {
        return pedidoRepo.findAllByOrderByFechaDesc();
    }

    public List<Pedido> listarPedidosPorCliente(Long clienteId) {
        if (!clienteRepo.existsById(clienteId)) {
            throw new RecursoNoEncontradoException("Cliente no encontrado con ID: " + clienteId);
        }
        return pedidoRepo.findByClienteIdOrderByFechaDesc(clienteId);
    }

    @Transactional
    public Pedido actualizarEstadoPedido(Long id, String nuevoEstado) {
        if (nuevoEstado == null || nuevoEstado.isBlank()) {
            throw new IllegalArgumentException("El estado es obligatorio");
        }
        String estadoNormalizado = nuevoEstado.trim().toUpperCase();
        if (!ESTADOS_VALIDOS.contains(estadoNormalizado)) {
            throw new IllegalArgumentException("Estado de pedido inválido: " + nuevoEstado);
        }

        if ("CANCELADO".equals(estadoNormalizado)) {
            return cancelarPedido(id);
        }

        Pedido pedido = pedidoRepo.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Pedido no encontrado con ID: " + id));

        if ("CANCELADO".equals(pedido.getEstado())) {
            throw new IllegalArgumentException("No se puede modificar un pedido ya cancelado");
        }

        pedido.setEstado(estadoNormalizado);
        return pedidoRepo.save(pedido);
    }

    @Transactional
    public Pedido cancelarPedido(Long id) {
        Pedido pedido = pedidoRepo.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Pedido no encontrado con ID: " + id));

        if ("CANCELADO".equals(pedido.getEstado())) {
            throw new IllegalArgumentException("El pedido ya fue cancelado previamente");
        }

        Map<Long, Integer> devoluciones = new TreeMap<>();
        for (DetallePedido det : pedido.getDetalles()) {
            devoluciones.merge(det.getProducto().getId(), det.getCantidad(), Integer::sum);
        }

        for (Map.Entry<Long, Integer> entry : devoluciones.entrySet()) {
            Producto prod = productoRepo.findByIdForUpdate(entry.getKey())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + entry.getKey()));
            prod.setStock(prod.getStock() + entry.getValue());
            productoRepo.save(prod);
        }

        pedido.setEstado("CANCELADO");
        return pedidoRepo.save(pedido);
    }
}
