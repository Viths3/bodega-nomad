package dev.viths.bodega;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class InventoryTest {
    static PostgreSQLContainer<?> postgres;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        String url = System.getenv("BODEGA_TEST_DB");
        if (url == null) {
            postgres = new PostgreSQLContainer<>("postgres:17-alpine");
            postgres.start();
            props.add("spring.datasource.url", postgres::getJdbcUrl);
            props.add("spring.datasource.username", postgres::getUsername);
            props.add("spring.datasource.password", postgres::getPassword);
        } else {
            props.add("spring.datasource.url", () -> url);
            props.add("spring.datasource.username", () -> System.getenv("BODEGA_TEST_USER"));
            props.add("spring.datasource.password", () -> System.getenv("BODEGA_TEST_PASSWORD"));
        }
    }

    @AfterAll
    static void closeDatabase() { if (postgres != null) postgres.stop(); }

    String token(MockHttpSession session) throws Exception {
        var result = mvc.perform(get("/api/csrf").session(session)).andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }

    void as(MockHttpSession session, String company, String role) throws Exception {
        mvc.perform(post("/api/demo/session").session(session).header("X-CSRF-TOKEN", token(session))
            .contentType("application/json").content("""
                {"company":"%s","role":"%s"}
                """.formatted(company, role))).andExpect(status().isOk());
    }

    String request(MockHttpSession session, int units) throws Exception {
        MvcResult result = mvc.perform(post("/api/adjustments").session(session).header("X-CSRF-TOKEN", token(session))
            .contentType("application/json").content("""
                {"sku":"CBL-01","units":%d,"reason":"Physical count"}
                """.formatted(units))).andExpect(status().isCreated()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    @Test
    void protectsRolesCompaniesSessionsAndCsrf() throws Exception {
        var session = new MockHttpSession();
        mvc.perform(get("/api/inventory")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/demo/session").session(session).contentType("application/json")
            .content("{\"company\":\"ANDES\",\"role\":\"OPERATOR\"}")).andExpect(status().isForbidden());
        as(session, "ANDES", "OPERATOR");
        String id = request(session, 7);
        mvc.perform(post("/api/adjustments/"+id+"/approve").session(session).header("X-CSRF-TOKEN", token(session)))
            .andExpect(status().isForbidden());
        as(session, "COSTA", "SUPERVISOR");
        mvc.perform(get("/api/adjustments/"+id).session(session)).andExpect(status().isNotFound());
        mvc.perform(post("/api/adjustments/"+id+"/approve").session(session).header("X-CSRF-TOKEN", token(session)))
            .andExpect(status().isNotFound());
        mvc.perform(get("/api/inventory").session(session)).andExpect(jsonPath("$[1].units").value(24));
        var stranger = new MockHttpSession();
        as(stranger, "ANDES", "AUDITOR");
        mvc.perform(get("/api/adjustments/"+id).session(stranger)).andExpect(status().isNotFound());
        mvc.perform(post("/api/adjustments").session(stranger).header("X-CSRF-TOKEN", token(stranger))
            .contentType("application/json").content("{\"sku\":\"CBL-01\",\"units\":5,\"reason\":\"Audit only\"}"))
            .andExpect(status().isForbidden());
        as(session, "ANDES", "SUPERVISOR");
        mvc.perform(post("/api/adjustments/"+id+"/approve").session(session).header("X-CSRF-TOKEN", token(session)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.approvedBy").value("andes/supervisor"));
        mvc.perform(get("/api/inventory").session(session)).andExpect(jsonPath("$[1].units").value(7));
    }

    @Test
    void serializesApprovalsAndRejectsStaleCounts() throws Exception {
        var session = new MockHttpSession();
        as(session, "ANDES", "OPERATOR");
        String first = request(session, 7);
        String stale = request(session, 4);
        as(session, "ANDES", "SUPERVISOR");
        String csrf = token(session);
        Callable<Integer> approve = () -> mvc.perform(post("/api/adjustments/"+first+"/approve")
            .session(session).header("X-CSRF-TOKEN", csrf)).andReturn().getResponse().getStatus();
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (var result : executor.invokeAll(Stream.of(approve, approve).toList())) assertEquals(200, result.get());
        }
        mvc.perform(post("/api/adjustments/"+stale+"/approve").session(session).header("X-CSRF-TOKEN", csrf))
            .andExpect(status().isConflict());
        mvc.perform(get("/api/inventory").session(session))
            .andExpect(jsonPath("$[1].units").value(7)).andExpect(jsonPath("$[1].revision").value(1));
    }
}
