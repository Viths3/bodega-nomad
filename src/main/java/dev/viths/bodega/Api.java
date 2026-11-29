package dev.viths.bodega;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import dev.viths.bodega.Security.*;

@RestController
class Api {
    private final Inventory inventory;
    private final HttpSessionSecurityContextRepository contexts;

    Api(Inventory inventory, HttpSessionSecurityContextRepository contexts) {
        this.inventory = inventory;
        this.contexts = contexts;
    }

    record SessionInput(@NotNull Company company, @NotNull Role role) {}
    record AdjustmentInput(@NotBlank @Size(max=30) String sku,
                           @NotNull @Min(0) @Max(100000) Integer units,
                           @NotBlank @Size(min=5,max=220) String reason) {}

    @GetMapping("/health")
    Map<String,String> health() { return Map.of("status", "ok"); }

    @GetMapping("/api/csrf")
    Map<String,String> csrf(CsrfToken csrf) {
        return Map.of("header", csrf.getHeaderName(), "token", csrf.getToken());
    }

    @PostMapping("/api/demo/session")
    Map<String,String> session(@Valid @RequestBody SessionInput input, HttpServletRequest request,
                               HttpServletResponse response, @AuthenticationPrincipal Actor previous) {
        UUID workspace = previous == null ? UUID.randomUUID() : previous.workspace();
        inventory.seed(workspace);
        if (previous == null) {
            request.getSession();
            request.changeSessionId();
        }
        Actor actor = new Actor(workspace, input.company(), input.role());
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
            actor, null, List.of(new SimpleGrantedAuthority("ROLE_" + actor.role().name()))));
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return Map.of("company", actor.company().name(), "role", actor.role().name());
    }

    @GetMapping("/api/inventory")
    List<Inventory.Item> stock(@AuthenticationPrincipal Actor actor) { return inventory.items(actor); }

    @GetMapping("/api/adjustments")
    List<Inventory.Change> changes(@AuthenticationPrincipal Actor actor) { return inventory.changes(actor); }

    @GetMapping("/api/adjustments/{id}")
    Inventory.Change change(@AuthenticationPrincipal Actor actor, @PathVariable UUID id) { return inventory.change(actor, id); }

    @PostMapping("/api/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    Inventory.Change request(@AuthenticationPrincipal Actor actor, @Valid @RequestBody AdjustmentInput input) {
        return inventory.request(actor, input.sku(), input.units(), input.reason().strip());
    }

    @PostMapping("/api/adjustments/{id}/approve")
    Inventory.Change approve(@AuthenticationPrincipal Actor actor, @PathVariable UUID id) {
        return inventory.approve(actor, id);
    }
}
