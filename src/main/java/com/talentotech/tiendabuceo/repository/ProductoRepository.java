package com.talentotech.tiendabuceo.repository;

import com.talentotech.tiendabuceo.model.Producto;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProductoRepository extends JpaRepository<Producto, Long> {
    List<Producto> findByCategoriaIgnoreCase(String categoria);
    boolean existsByNombreIgnoreCaseAndMarcaIgnoreCase(String nombre, String marca);
    boolean existsByNombreIgnoreCaseAndMarcaIgnoreCaseAndIdNot(String nombre, String marca, Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Producto p WHERE p.id = :id")
    Optional<Producto> findByIdForUpdate(@Param("id") Long id);
}
