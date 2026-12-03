# AquaPro — Tienda de Buceo

API RESTful y aplicación web para la gestión de productos, clientes y pedidos de una tienda de equipamiento de buceo, desarrollada con Spring Boot. Los datos se persisten en una base MySQL.

## Tecnologías

- Java 17
- Spring Boot 3.5.16 (Spring Web MVC, Bean Validation)
- Spring Data JPA / Hibernate
- MySQL
- Lombok
- SpringDoc OpenAPI (Swagger UI)
- Maven (incluye Maven Wrapper)
- Front-End integrado (HTML5, CSS3, Bootstrap 5, JavaScript Fetch API)

## Requisitos previos

- JDK 17 o superior
- MySQL en ejecución en `localhost:3306`
- Un navegador web o un cliente HTTP para probar los endpoints (por ejemplo, la extensión **REST Client** de VS Code)

## Estructura del proyecto

```text
src/main/java/com/talentotech/tiendabuceo/
├── TiendaBuceoApplication.java          # Clase principal
├── config/
│   └── DataLoader.java                  # Precarga inicial de productos y clientes
├── controller/
│   └── TiendaController.java            # Endpoints REST (/api/productos, /clientes, /pedidos)
├── service/
│   └── TiendaService.java               # Lógica de negocio y control de stock
├── repository/
│   ├── ProductoRepository.java          # Acceso a datos de productos
│   ├── ClienteRepository.java           # Acceso a datos de clientes
│   └── PedidoRepository.java            # Acceso a datos de pedidos
├── model/
│   ├── Producto.java                    # Entidad Producto
│   ├── Cliente.java                     # Entidad Cliente
│   ├── Pedido.java                      # Entidad Pedido
│   └── DetallePedido.java               # Entidad DetallePedido
├── dto/
│   └── PedidoRequestDTO.java            # DTO para creación de pedidos
└── exception/
    ├── GlobalExceptionHandler.java      # Manejo centralizado de errores (@RestControllerAdvice)
    ├── RecursoNoEncontradoException.java
    ├── ProductoDuplicadoException.java
    └── StockInsuficienteException.java

src/main/resources/
├── application.properties               # Configuración de MySQL y JPA
└── static/                              # Interfaz web (index.html, app.js e imágenes)
```

La aplicación sigue una arquitectura en capas: controlador → servicio → repositorio → base de datos.

## Configuración de la base de datos

La conexión se define en `src/main/resources/application.properties`:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/tienda_buceo?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=America/Argentina/Buenos_Aires
spring.datasource.username=root
spring.datasource.password=

spring.jpa.hibernate.ddl-auto=update
spring.jpa.show-sql=true
spring.jpa.properties.hibernate.format_sql=true
```

Como la URL incluye `createDatabaseIfNotExist=true` y `ddl-auto` está en `update`, al iniciar con MySQL encendido la aplicación crea automáticamente la base `tienda_buceo`, genera las tablas y `DataLoader` precarga 5 productos y 2 clientes iniciales si la base está vacía.

Si el usuario o la contraseña de MySQL son otros, se modifican en `application.properties`.

## Cómo ejecutar

Desde la carpeta del proyecto:

```bash
# Linux / macOS
./mvnw spring-boot:run

# Windows
.\mvnw.cmd spring-boot:run
```

La aplicación y la API quedan disponibles en `http://localhost:8080` (y la documentación Swagger en `http://localhost:8080/swagger-ui/index.html`).

## Pruebas

El archivo `pruebas.http` contiene solicitudes de ejemplo para la extensión **REST Client** de VS Code sobre los endpoints principales:

### Productos (`/api/productos`)
| Método | Endpoint | Descripción | Códigos HTTP |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/productos` | Lista productos (permite filtrar con `?categoria=`) | `200 OK` |
| `GET` | `/api/productos/{id}` | Obtiene un producto por ID | `200 OK`, `404 Not Found` |
| `POST` | `/api/productos` | Crea un producto con validaciones (`@Valid`) | `201 Created`, `400 Bad Request`, `409 Conflict` |
| `PUT` | `/api/productos/{id}` | Actualiza un producto existente | `200 OK`, `400 Bad Request`, `404 Not Found`, `409 Conflict` |
| `PATCH` | `/api/productos/{id}/stock?stock=X` | Actualiza únicamente el stock | `200 OK`, `400 Bad Request`, `404 Not Found` |
| `DELETE` | `/api/productos/{id}` | Elimina un producto | `204 No Content`, `404 Not Found` |

### Clientes y Pedidos (`/api/clientes`, `/api/pedidos`)
| Método | Endpoint | Descripción | Códigos HTTP |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/clientes` | Lista clientes registrados | `200 OK` |
| `GET` | `/api/clientes/{id}/pedidos` | Historial de pedidos por cliente | `200 OK`, `404 Not Found` |
| `POST` | `/api/clientes` | Registra un cliente | `201 Created`, `400 Bad Request` |
| `GET` | `/api/pedidos` | Lista todos los pedidos | `200 OK` |
| `POST` | `/api/pedidos` | Crea un pedido, valida y descuenta stock | `201 Created`, `400 Bad Request`, `404 Not Found` |
| `PATCH` | `/api/pedidos/{id}/estado?estado=X` | Cambia estado (`PENDIENTE`, `CONFIRMADO`, `PAGADO`, `ENVIADO`, `ENTREGADO`, `CANCELADO`) | `200 OK`, `400 Bad Request`, `404 Not Found` |
| `PATCH` | `/api/pedidos/{id}/cancelar` | Cancela un pedido y restaura el stock | `200 OK`, `400 Bad Request`, `404 Not Found` |

Para ejecutar las pruebas de Maven:

```bash
# Linux / macOS
./mvnw test

# Windows
.\mvnw.cmd test
```