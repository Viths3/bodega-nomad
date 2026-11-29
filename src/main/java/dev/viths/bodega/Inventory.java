package dev.viths.bodega;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import dev.viths.bodega.Security.Actor;

@Service
class Inventory {
    record Item(String sku, String name, int units, long revision) {}
    record Change(UUID id, String sku, long expectedRevision, int beforeUnits, int targetUnits,
                  String reason, String requestedBy, String approvedBy, String status,
                  java.time.OffsetDateTime requestedAt, java.time.OffsetDateTime approvedAt) {}

    private final JdbcClient db;
    Inventory(JdbcClient db) { this.db = db; }

    @Transactional
    public void seed(UUID workspace) {
        if (db.sql("INSERT INTO demo_workspace(id) VALUES (?) ON CONFLICT DO NOTHING").param(workspace).update() == 0) return;
        db.sql("""
            INSERT INTO stock(workspace,company,sku,name,units) VALUES
            (?, 'ANDES', 'CBL-01', 'Cable USB-C', 10),
            (?, 'ANDES', 'ADP-02', 'Adaptador USB', 18),
            (?, 'COSTA', 'CBL-01', 'Cable USB-C', 24),
            (?, 'COSTA', 'ADP-02', 'Adaptador USB', 8)
            """).params(workspace, workspace, workspace, workspace).update();
    }

    List<Item> items(Actor actor) {
        return db.sql("SELECT sku,name,units,revision FROM stock WHERE workspace=? AND company=? ORDER BY sku")
            .params(actor.workspace(), actor.company().name()).query(Item.class).list();
    }

    List<Change> changes(Actor actor) {
        return db.sql("SELECT * FROM adjustment WHERE workspace=? AND company=? ORDER BY requested_at DESC,id LIMIT 100")
            .params(actor.workspace(), actor.company().name()).query(Change.class).list();
    }

    Change change(Actor actor, UUID id) {
        return db.sql("SELECT * FROM adjustment WHERE workspace=? AND company=? AND id=?")
            .params(actor.workspace(), actor.company().name(), id).query(Change.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Transactional
    public Change request(Actor actor, String sku, int target, String reason) {
        Item item = db.sql("SELECT sku,name,units,revision FROM stock WHERE workspace=? AND company=? AND sku=?")
            .params(actor.workspace(), actor.company().name(), sku).query(Item.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (item.units() == target) throw new ResponseStatusException(HttpStatus.CONFLICT);
        UUID id = UUID.randomUUID();
        db.sql("""
            INSERT INTO adjustment(id,workspace,company,sku,expected_revision,before_units,target_units,reason,requested_by)
            VALUES (?,?,?,?,?,?,?,?,?)
            """).params(id, actor.workspace(), actor.company().name(), sku, item.revision(), item.units(), target, reason, actor.name()).update();
        return change(actor, id);
    }

    @Transactional
    public Change approve(Actor actor, UUID id) {
        Change change = db.sql("SELECT * FROM adjustment WHERE workspace=? AND company=? AND id=? FOR UPDATE")
            .params(actor.workspace(), actor.company().name(), id).query(Change.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if ("APPROVED".equals(change.status())) return change;
        int updated = db.sql("UPDATE stock SET units=?, revision=revision+1 WHERE workspace=? AND company=? AND sku=? AND revision=?")
            .params(change.targetUnits(), actor.workspace(), actor.company().name(), change.sku(), change.expectedRevision()).update();
        if (updated != 1) throw new ResponseStatusException(HttpStatus.CONFLICT);
        db.sql("""
            UPDATE adjustment SET status='APPROVED', approved_by=?, approved_at=CURRENT_TIMESTAMP
            WHERE workspace=? AND company=? AND id=?
            """).params(actor.name(), actor.workspace(), actor.company().name(), id).update();
        return change(actor, id);
    }

    @Scheduled(fixedDelay = 3600000)
    void expireDemoData() {
        db.sql("DELETE FROM demo_workspace WHERE created_at < CURRENT_TIMESTAMP - INTERVAL '1 day'").update();
    }
}
