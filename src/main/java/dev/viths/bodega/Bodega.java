package dev.viths.bodega;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class Bodega {
    public static void main(String[] args) {
        SpringApplication.run(Bodega.class, args);
    }
}
