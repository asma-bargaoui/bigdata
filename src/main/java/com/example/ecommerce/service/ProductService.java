package com.example.ecommerce.service;

import com.example.ecommerce.dto.ProductResponse;
import com.example.ecommerce.entity.Product;
import com.example.ecommerce.repository.ProductRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;

@Service
public class ProductService implements CommandLineRunner {
    private static final long SMARTPHONES = 2053013555631882655L;
    private static final long LAPTOPS = 2053013558920217191L;
    private static final long APPLIANCES = 2053013554658804075L;

    private final ProductRepository productRepository;

    public ProductService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    public List<ProductResponse> getProducts() {
        return productRepository.findAll().stream().map(ProductResponse::from).toList();
    }

    @Override
    public void run(String... args) {
        if (productRepository.count() != 0) {
            return;
        }
        productRepository.saveAll(List.of(
                product(1003461, SMARTPHONES, "electronics.smartphone", "xiaomi", "Xiaomi Redmi 7A", "109.90"),
                product(1004781, SMARTPHONES, "electronics.smartphone", "samsung", "Samsung Galaxy A50", "299.00"),
                product(1005115, SMARTPHONES, "electronics.smartphone", "apple", "Apple iPhone 11", "799.00"),
                product(1002544, SMARTPHONES, "electronics.smartphone", "huawei", "Huawei P30 Lite", "249.00"),
                product(1004856, SMARTPHONES, "electronics.smartphone", "samsung", "Samsung Galaxy S10", "699.00"),
                product(1004870, SMARTPHONES, "electronics.smartphone", "apple", "Apple iPhone XR", "599.00"),
                product(1002524, SMARTPHONES, "electronics.smartphone", "xiaomi", "Xiaomi Redmi Note 8", "189.00"),
                product(1005135, SMARTPHONES, "electronics.smartphone", "oppo", "Oppo A5", "159.00"),
                product(1004258, SMARTPHONES, "electronics.smartphone", "samsung", "Samsung Galaxy A10", "129.00"),
                product(1004833, SMARTPHONES, "electronics.smartphone", "apple", "Apple iPhone 11 Pro", "999.00"),
                product(5100561, LAPTOPS, "electronics.notebook", "lenovo", "Lenovo IdeaPad 330", "549.00"),
                product(5100572, LAPTOPS, "electronics.notebook", "asus", "Asus VivoBook 15", "649.00"),
                product(5100601, LAPTOPS, "electronics.notebook", "hp", "HP Pavilion 15", "729.00"),
                product(5100640, LAPTOPS, "electronics.notebook", "acer", "Acer Aspire 5", "599.00"),
                product(5100666, LAPTOPS, "electronics.notebook", "dell", "Dell Inspiron 15", "779.00"),
                product(5100700, LAPTOPS, "electronics.notebook", "apple", "Apple MacBook Air", "1099.00"),
                product(5100712, LAPTOPS, "electronics.notebook", "lenovo", "Lenovo ThinkPad E590", "899.00"),
                product(5100733, LAPTOPS, "electronics.notebook", "asus", "Asus ZenBook 14", "999.00"),
                product(5100755, LAPTOPS, "electronics.notebook", "hp", "HP ProBook 450", "849.00"),
                product(5100777, LAPTOPS, "electronics.notebook", "acer", "Acer Swift 3", "699.00"),
                product(5000088, APPLIANCES, "appliances.sewing_machine", "janome", "Janome Sewing Machine", "293.65"),
                product(5000123, APPLIANCES, "appliances.kitchen.washer", "bosch", "Bosch Dishwasher", "429.00"),
                product(5000188, APPLIANCES, "appliances.kitchen.refrigerators", "samsung", "Samsung Refrigerator", "899.00"),
                product(5000214, APPLIANCES, "appliances.environment.vacuum", "dyson", "Dyson Vacuum Cleaner", "399.00"),
                product(5000250, APPLIANCES, "appliances.kitchen.microwave", "lg", "LG Microwave Oven", "179.00"),
                product(5000310, APPLIANCES, "appliances.environment.air_conditioner", "daikin", "Daikin Air Conditioner", "699.00"),
                product(5000342, APPLIANCES, "appliances.kitchen.washer", "lg", "LG Washing Machine", "599.00"),
                product(5000380, APPLIANCES, "appliances.kitchen.blender", "philips", "Philips Blender", "59.00"),
                product(5000411, APPLIANCES, "appliances.iron", "tefal", "Tefal Steam Iron", "49.00"),
                product(5000444, null, null, "", "Unbranded Home Appliance", "39.00"),
                product(1307310, 2053013553559896355L, "computers.peripherals.printer", "hp", "HP DeskJet Printer", "89.00"),
                product(1307331, 2053013553559896355L, "computers.peripherals.keyboard", "logitech", "Logitech Keyboard", "39.00"),
                product(1307352, 2053013553559896355L, "computers.peripherals.mouse", "logitech", "Logitech Wireless Mouse", "24.00"),
                product(1307373, 2053013553559896355L, "computers.peripherals.monitor", "samsung", "Samsung 24-inch Monitor", "189.00"),
                product(1307394, null, null, "sony", "Sony Wireless Headphones", "149.00"),
                product(1307415, 2053013553559896355L, "computers.peripherals.webcam", "logitech", "Logitech Webcam", "69.00"),
                product(1307436, 2053013553559896355L, "computers.components.videocards", "asus", "Asus Graphics Card", "329.00"),
                product(1307457, 2053013553559896355L, "computers.components.motherboard", "msi", "MSI Motherboard", "159.00"),
                product(1307478, null, null, "", "Unbranded USB Hub", "19.00"),
                product(1307499, 2053013553559896355L, "computers.peripherals.headphones", "jbl", "JBL Bluetooth Headphones", "79.00")
        ));
    }

    private Product product(long id, Long categoryId, String categoryCode, String brand, String name, String price) {
        Product product = new Product();
        product.setProductId(id);
        product.setCategoryId(categoryId);
        product.setCategoryCode(categoryCode);
        product.setBrand(brand);
        product.setName(name);
        product.setPrice(new BigDecimal(price));
        product.setImageUrl("");
        return product;
    }
}
