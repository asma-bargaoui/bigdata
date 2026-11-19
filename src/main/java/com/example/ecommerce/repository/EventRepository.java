package com.example.ecommerce.repository;

import com.example.ecommerce.entity.ClickEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface EventRepository extends JpaRepository<ClickEvent, Long> {
    List<ClickEvent> findAllByOrderByIdDesc(org.springframework.data.domain.Pageable pageable);

    List<ClickEvent> findByIdLessThanOrderByIdDesc(Long id, org.springframework.data.domain.Pageable pageable);

    long countByUserSessionAndEventType(String userSession, String eventType);

    long countByUserId(Long userId);

    Optional<ClickEvent> findTopByUserIdOrderByIdDesc(Long userId);

    @Query(value = """
            SELECT event_type, COUNT(DISTINCT user_session)
            FROM events
            GROUP BY event_type
            ORDER BY event_type
            """, nativeQuery = true)
    List<Object[]> countDistinctSessionsByEventType();

    @Query(value = """
            SELECT brand, COUNT(*) AS purchases, COALESCE(SUM(price), 0) AS revenue
            FROM events
            WHERE event_type = 'purchase' AND brand IS NOT NULL AND TRIM(brand) <> ''
            GROUP BY brand
            ORDER BY purchases DESC, revenue DESC
            LIMIT 10
            """, nativeQuery = true)
    List<Object[]> findTopPurchaseBrands();

    @Query(value = """
            SELECT HOUR(STR_TO_DATE(event_time, '%Y-%m-%d %H:%i:%s UTC')) AS event_hour, COUNT(*) AS views
            FROM events
            WHERE event_type = 'view'
            GROUP BY event_hour
            ORDER BY event_hour
            """, nativeQuery = true)
    List<Object[]> countViewsByHour();

    @Query(value = """
            SELECT COALESCE(SUM(price), 0)
            FROM events
            WHERE user_id = :userId AND event_type = 'purchase'
            """, nativeQuery = true)
    BigDecimal sumPurchasesByUserId(@Param("userId") Long userId);
}
