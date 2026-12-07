import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Banknote,
  Ban,
  Check,
  CreditCard,
  Gift,
  Merge,
  Minus,
  MoveRight,
  Plus,
  Printer,
  Search,
  Settings2,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { useFloorPlanStore } from "../store/floorPlanStore";
import {
  adjustedLineQuantity,
  billableLineQuantity,
  categoryLabels,
  lineUnitPrice,
  orderGross,
  paidAmount,
  paidLineQuantity,
  pendingOrderLines,
  useServiceStore,
} from "../store/serviceStore";
import type { FloorSpace, FloorTable } from "../types/floorPlan";
import type {
  PaymentMethod,
  ProductCategory,
  TableOrder,
} from "../types/service";
import "./ServiceView.css";

const statusLabels: Record<FloorTable["status"], string> = {
  free: "Libre",
  occupied: "Ocupada",
  reserved: "Reservada",
};

const money = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

function elapsedLabel(iso: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60_000),
  );
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 12 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `desde ${new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(iso))}`;
}

const tableNumber = (name: string) =>
  name.replace(/\D/g, "").slice(-2) || name.slice(0, 3);

function activeOrderFor(tableId: string, orders: TableOrder[]) {
  return [...orders]
    .reverse()
    .find((order) => order.tableId === tableId && order.status !== "closed");
}

export function ServiceView({ space }: { space: FloorSpace }) {
  const products = useServiceStore((state) => state.products);
  const orders = useServiceStore((state) => state.orders);
  const kitchenTickets = useServiceStore((state) => state.kitchenTickets);
  const reservations = useServiceStore((state) => state.reservations);
  const addProduct = useServiceStore((state) => state.addProduct);
  const updateLine = useServiceStore((state) => state.updateLine);
  const toggleLineModifier = useServiceStore(
    (state) => state.toggleLineModifier,
  );
  const setLineNote = useServiceStore((state) => state.setLineNote);
  const sendOrderToKitchen = useServiceStore(
    (state) => state.sendOrderToKitchen,
  );
  const setOrderNotes = useServiceStore((state) => state.setOrderNotes);
  const setDiscount = useServiceStore((state) => state.setDiscount);
  const recordAdjustment = useServiceStore((state) => state.recordAdjustment);
  const recordPayment = useServiceStore((state) => state.recordPayment);
  const recordItemPayment = useServiceStore((state) => state.recordItemPayment);
  const transferItems = useServiceStore((state) => state.transferItems);
  const mergeOrders = useServiceStore((state) => state.mergeOrders);
  const transferOrder = useServiceStore((state) => state.transferOrder);
  const adjustStock = useServiceStore((state) => state.adjustStock);
  const toggleAvailability = useServiceStore(
    (state) => state.toggleAvailability,
  );
  const updateTable = useFloorPlanStore((state) => state.updateTable);
  const [selectedTableId, setSelectedTableId] = useState(
    space.tables.find((table) => table.status === "occupied")?.id ??
      space.tables[0]?.id ??
      "",
  );
  const [tableFilter, setTableFilter] = useState<"all" | FloorTable["status"]>(
    "all",
  );
  const [catalogMode, setCatalogMode] = useState<"menu" | "stock">("menu");
  const [category, setCategory] = useState<"all" | ProductCategory>("all");
  const [query, setQuery] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentView, setPaymentView] = useState<"items" | "equal" | "amount">(
    "items",
  );
  const [selectedPaymentItems, setSelectedPaymentItems] = useState<
    Record<string, number>
  >({});
  const [splitParts, setSplitParts] = useState(2);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [lineAction, setLineAction] = useState<{
    lineId: string;
    type: "void" | "complimentary";
    quantity: number;
    reason: string;
  } | null>(null);
  const [accountTool, setAccountTool] = useState<"items" | "merge" | null>(
    null,
  );
  const [toolTargetId, setToolTargetId] = useState("");
  const [selectedTransferItems, setSelectedTransferItems] = useState<
    Record<string, number>
  >({});
  const [receiptOpen, setReceiptOpen] = useState(false);

  const selectedTable =
    space.tables.find((table) => table.id === selectedTableId) ??
    space.tables[0];
  const order = selectedTable
    ? activeOrderFor(selectedTable.id, orders)
    : undefined;
  const gross = order ? orderGross(order, products) : 0;
  const paid = order ? paidAmount(order) : 0;
  const remaining = Math.max(0, gross - paid);
  const rawSubtotal =
    order?.lines.reduce(
      (sum, line) =>
        sum +
        lineUnitPrice(line, products) * billableLineQuantity(order, line.id),
      0,
    ) ?? 0;
  const tax = gross - gross / 1.1;
  const pendingLines = order ? pendingOrderLines(order, kitchenTickets) : [];
  const pendingItems = pendingLines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );
  const orderTickets = order
    ? kitchenTickets.filter((ticket) => ticket.orderId === order.id)
    : [];
  const openOrders = orders.filter((item) => item.status !== "closed");
  const selectedItemsTotal = order
    ? Object.entries(selectedPaymentItems).reduce(
        (total, [lineId, quantity]) => {
          const line = order.lines.find((item) => item.id === lineId);
          return total + (line ? lineUnitPrice(line, products) * quantity : 0);
        },
        0,
      ) *
      (1 - order.discount / 100)
    : 0;

  const liveTables = space.tables.map((table) => {
    const tableOrder = activeOrderFor(table.id, orders);
    const status: FloorTable["status"] = tableOrder
      ? "occupied"
      : table.status === "occupied"
        ? "free"
        : table.status;
    return { table, status, order: tableOrder };
  });
  const visibleTables = liveTables.filter(
    ({ status }) => tableFilter === "all" || status === tableFilter,
  );
  const busyTables = liveTables.filter(({ order }) => order).length;
  const busyCovers = liveTables.reduce(
    (sum, { order }) => sum + (order?.covers ?? 0),
    0,
  );
  const visibleProducts = useMemo(
    () =>
      products.filter((product) => {
        const matchesCategory =
          category === "all" || product.category === category;
        const matchesQuery = product.name
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        return matchesCategory && matchesQuery;
      }),
    [category, products, query],
  );

  const handleAddProduct = (productId: string) => {
    if (!selectedTable) return;
    const lineId = addProduct(selectedTable.id, productId, selectedTable.seats);
    const product = products.find((item) => item.id === productId);
    if (lineId && (product?.modifiers?.length || product?.allergens?.length))
      setEditingLineId(lineId);
    if (selectedTable.status !== "occupied")
      updateTable(selectedTable.id, { status: "occupied" }, false);
  };

  const handleItemPayment = () => {
    if (
      !order ||
      !selectedTable ||
      selectedItemsTotal <= 0 ||
      selectedItemsTotal > remaining + 0.01
    )
      return;
    const closes = selectedItemsTotal >= remaining - 0.01;
    recordItemPayment(
      order.id,
      paymentMethod,
      Object.entries(selectedPaymentItems).map(([lineId, quantity]) => ({
        lineId,
        quantity,
      })),
    );
    setSelectedPaymentItems({});
    if (closes) {
      updateTable(selectedTable.id, { status: "free" }, false);
      setPaymentOpen(false);
    }
  };

  const handleEqualPayment = () => {
    if (!order || splitParts < 1) return;
    const amount = remaining / splitParts;
    const closes = splitParts === 1;
    recordPayment(order.id, paymentMethod, amount);
    if (closes && selectedTable) {
      updateTable(selectedTable.id, { status: "free" }, false);
      setPaymentOpen(false);
    } else setSplitParts((parts) => Math.max(1, parts - 1));
  };

  const setSelectedItemQuantity = (
    lineId: string,
    quantity: number,
    maximum: number,
  ) =>
    setSelectedPaymentItems((current) => {
      const next = { ...current };
      const accepted = Math.min(maximum, Math.max(0, quantity));
      if (accepted) next[lineId] = accepted;
      else delete next[lineId];
      return next;
    });

  const setTransferItemQuantity = (
    lineId: string,
    quantity: number,
    maximum: number,
  ) =>
    setSelectedTransferItems((current) => {
      const next = { ...current };
      const accepted = Math.min(maximum, Math.max(0, quantity));
      if (accepted) next[lineId] = accepted;
      else delete next[lineId];
      return next;
    });

  const handleAdjustment = () => {
    if (!order || !lineAction || !lineAction.reason.trim()) return;
    const line = order.lines.find((item) => item.id === lineAction.lineId);
    const closes =
      !!line &&
      remaining -
        lineUnitPrice(line, products) *
          lineAction.quantity *
          (1 - order.discount / 100) <=
        0.01;
    recordAdjustment(
      order.id,
      lineAction.lineId,
      lineAction.type,
      lineAction.quantity,
      lineAction.reason,
    );
    if (closes && selectedTable)
      updateTable(selectedTable.id, { status: "free" }, false);
    setLineAction(null);
  };

  const handleItemTransfer = () => {
    if (!order || !selectedTable || !toolTargetId) return;
    const targetTable = space.tables.find((table) => table.id === toolTargetId);
    if (!targetTable) return;
    const selections = Object.entries(selectedTransferItems).map(
      ([lineId, quantity]) => ({ lineId, quantity }),
    );
    if (
      !selections.length ||
      !transferItems(order.id, targetTable.id, targetTable.seats, selections)
    )
      return;
    updateTable(targetTable.id, { status: "occupied" }, false);
    const moved = selections.reduce((total, item) => total + item.quantity, 0);
    if (moved >= order.lines.reduce((total, line) => total + line.quantity, 0))
      updateTable(selectedTable.id, { status: "free" }, false);
    setSelectedTransferItems({});
    setToolTargetId("");
    setAccountTool(null);
  };

  const handleMerge = () => {
    if (!order || !selectedTable || !toolTargetId) return;
    const targetOrder = orders.find((item) => item.id === toolTargetId);
    if (!targetOrder) return;
    mergeOrders(order.id, targetOrder.id);
    updateTable(selectedTable.id, { status: "free" }, false);
    updateTable(targetOrder.tableId, { status: "occupied" }, false);
    setSelectedTableId(targetOrder.tableId);
    setToolTargetId("");
    setAccountTool(null);
  };

  const handleTransfer = () => {
    if (!order || !selectedTable || !transferTargetId) return;
    transferOrder(order.id, transferTargetId);
    updateTable(selectedTable.id, { status: "free" }, false);
    updateTable(transferTargetId, { status: "occupied" }, false);
    setSelectedTableId(transferTargetId);
    setTransferTargetId("");
    setTransferOpen(false);
  };

  const handlePayment = () => {
    if (!order) return;
    const amount = Number(paymentAmount.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const closes = amount >= remaining - 0.01;
    recordPayment(order.id, paymentMethod, amount);
    if (closes && selectedTable)
      updateTable(selectedTable.id, { status: "free" }, false);
    setPaymentAmount("");
    if (closes) setPaymentOpen(false);
  };

  return (
    <main className="service-shell">
      <div className="service-layout">
        <aside className="table-rail">
          <header className="rail-head">
            <div>
              <h2>Mesas</h2>
              <p>
                {busyTables} de {space.tables.length} ocupadas · {busyCovers} pax
              </p>
            </div>
          </header>
          <div className="seg rail-filter">
            {(
              [
                ["all", "Todas"],
                ["free", "Libres"],
                ["occupied", "Ocupadas"],
                ["reserved", "Reserv."],
              ] as const
            ).map(([id, label]) => (
              <button
                className={tableFilter === id ? "active" : ""}
                key={id}
                onClick={() => setTableFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="table-grid">
            {visibleTables.map(({ table, status, order: tableOrder }) => {
              const ready = tableOrder
                ? kitchenTickets.some(
                    (ticket) =>
                      ticket.orderId === tableOrder.id &&
                      ticket.status === "ready",
                  )
                : false;
              const booking = reservations.find(
                (item) => item.tableId === table.id && item.status === "booked",
              );
              return (
                <button
                  className={`table-tile ${status} ${selectedTable?.id === table.id ? "selected" : ""}`}
                  key={table.id}
                  aria-label={`${table.name}, ${statusLabels[status]}`}
                  onClick={() => {
                    setSelectedTableId(table.id);
                    setPaymentOpen(false);
                  }}
                >
                  <span className="tile-number">{tableNumber(table.name)}</span>
                  <span className="tile-seats">{tableOrder?.covers ?? table.seats} pax</span>
                  <span className="tile-info">
                    {tableOrder
                      ? elapsedLabel(tableOrder.openedAt)
                      : booking
                        ? `Reserva ${new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(booking.time))}`
                        : statusLabels[status]}
                  </span>
                  {tableOrder && (
                    <span className="tile-total">
                      {money.format(
                        Math.max(0, orderGross(tableOrder, products) - paidAmount(tableOrder)),
                      )}
                    </span>
                  )}
                  {ready && <span className="tile-flag">Pase</span>}
                </button>
              );
            })}
          </div>
        </aside>

        <section className="ticket-panel">
          {selectedTable ? (
            <>
              <header className="ticket-heading">
                <div className="ticket-table">
                  <h1>{selectedTable.name}</h1>
                  <p>
                    {order?.covers ?? selectedTable.seats} pax
                    {order && <> · abierta {elapsedLabel(order.openedAt)}</>}
                  </p>
                </div>
                <div className="ticket-heading-actions">
                  {order && (
                    <div className="account-toolbar">
                      <button
                        title="Mover toda la cuenta"
                        onClick={() => {
                          setTransferOpen((open) => !open);
                          setAccountTool(null);
                        }}
                      >
                        <MoveRight size={14} /> Mesa
                      </button>
                      <button
                        title="Mover artículos a otra mesa"
                        onClick={() => {
                          setAccountTool(
                            accountTool === "items" ? null : "items",
                          );
                          setTransferOpen(false);
                          setToolTargetId("");
                        }}
                      >
                        <ArrowRightLeft size={14} /> Artículos
                      </button>
                      <button
                        title="Unir con otra cuenta"
                        onClick={() => {
                          setAccountTool(
                            accountTool === "merge" ? null : "merge",
                          );
                          setTransferOpen(false);
                          setToolTargetId("");
                        }}
                      >
                        <Merge size={14} /> Unir
                      </button>
                      <button
                        title="Vista previa del ticket"
                        onClick={() => setReceiptOpen(true)}
                      >
                        <Printer size={14} /> Ticket
                      </button>
                    </div>
                  )}
                  <span
                    className={`order-stage ${pendingItems ? "draft" : (order?.status ?? "empty")}`}
                  >
                    {!order
                      ? "Sin abrir"
                      : pendingItems
                        ? `${pendingItems} nuevo${pendingItems === 1 ? "" : "s"} sin enviar`
                        : order.status === "sent"
                          ? "Pendiente de cocina"
                          : order.status === "preparing"
                            ? "Preparando"
                            : order.status === "ready"
                              ? "Lista para servir"
                              : "Todo servido"}
                  </span>
                </div>
              </header>

              {transferOpen && order && (
                <div className="transfer-panel">
                  <div>
                    <strong>Trasladar cuenta</strong>
                    <small>Las comandas activas seguirán a la nueva mesa</small>
                  </div>
                  <select
                    value={transferTargetId}
                    onChange={(event) =>
                      setTransferTargetId(event.target.value)
                    }
                  >
                    <option value="">Seleccionar mesa libre</option>
                    {space.tables
                      .filter(
                        (table) =>
                          table.id !== selectedTable.id &&
                          table.status === "free",
                      )
                      .map((table) => (
                        <option value={table.id} key={table.id}>
                          {table.name} · {table.seats} plazas
                        </option>
                      ))}
                  </select>
                  <button disabled={!transferTargetId} onClick={handleTransfer}>
                    Confirmar traslado
                  </button>
                </div>
              )}

              {accountTool === "items" && order && (
                <div className="account-tool-panel">
                  <div className="account-tool-heading">
                    <div>
                      <strong>Trasladar artículos</strong>
                      <small>
                        Selecciona consumos no cobrados y su mesa de destino
                      </small>
                    </div>
                    <button onClick={() => setAccountTool(null)}>
                      <X size={15} />
                    </button>
                  </div>
                  <div className="transfer-item-list">
                    {order.lines.map((line) => {
                      const product = products.find(
                        (item) => item.id === line.productId,
                      );
                      if (!product) return null;
                      const available = Math.max(
                        0,
                        billableLineQuantity(order, line.id) -
                          paidLineQuantity(order, line.id),
                      );
                      const selected = selectedTransferItems[line.id] ?? 0;
                      return (
                        <div
                          className={available ? "" : "disabled"}
                          key={line.id}
                        >
                          <span>
                            <strong>{product.name}</strong>
                            <small>{available} disponibles</small>
                          </span>
                          <div className="compact-stepper">
                            <button
                              disabled={!selected}
                              onClick={() =>
                                setTransferItemQuantity(
                                  line.id,
                                  selected - 1,
                                  available,
                                )
                              }
                            >
                              <Minus size={11} />
                            </button>
                            <strong>{selected}</strong>
                            <button
                              disabled={selected >= available}
                              onClick={() =>
                                setTransferItemQuantity(
                                  line.id,
                                  selected + 1,
                                  available,
                                )
                              }
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="account-tool-confirm">
                    <select
                      value={toolTargetId}
                      onChange={(event) => setToolTargetId(event.target.value)}
                    >
                      <option value="">Mesa de destino</option>
                      {space.tables
                        .filter(
                          (table) =>
                            table.id !== selectedTable.id &&
                            table.status !== "reserved",
                        )
                        .map((table) => (
                          <option value={table.id} key={table.id}>
                            {table.name} ·{" "}
                            {activeOrderFor(table.id, orders)
                              ? "cuenta abierta"
                              : "libre"}
                          </option>
                        ))}
                    </select>
                    <button
                      disabled={
                        !toolTargetId ||
                        !Object.keys(selectedTransferItems).length
                      }
                      onClick={handleItemTransfer}
                    >
                      <ArrowRightLeft size={13} /> Trasladar selección
                    </button>
                  </div>
                </div>
              )}

              {accountTool === "merge" && order && (
                <div className="account-tool-panel merge-panel">
                  <div className="account-tool-heading">
                    <div>
                      <strong>Unir cuentas</strong>
                      <small>
                        Todo el consumo y los pagos pasarán a la cuenta de
                        destino
                      </small>
                    </div>
                    <button onClick={() => setAccountTool(null)}>
                      <X size={15} />
                    </button>
                  </div>
                  <div className="merge-options">
                    {openOrders
                      .filter((item) => item.id !== order.id)
                      .map((item) => {
                        const table = space.tables.find(
                          (entry) => entry.id === item.tableId,
                        );
                        return (
                          <button
                            className={toolTargetId === item.id ? "active" : ""}
                            key={item.id}
                            onClick={() => setToolTargetId(item.id)}
                          >
                            <span>{table?.name ?? "Mesa"}</span>
                            <strong>
                              {money.format(
                                orderGross(item, products) - paidAmount(item),
                              )}
                            </strong>
                            <small>{item.covers} comensales</small>
                          </button>
                        );
                      })}
                    {openOrders.length <= 1 && (
                      <p>No hay otra cuenta abierta en este espacio.</p>
                    )}
                  </div>
                  <div className="account-tool-confirm">
                    <span>La mesa actual quedará libre</span>
                    <button disabled={!toolTargetId} onClick={handleMerge}>
                      <Merge size={13} /> Confirmar unión
                    </button>
                  </div>
                </div>
              )}

              <div className="ticket-body">
                {!order?.lines.length ? (
                  <div className="empty-ticket">
                    <h2>Mesa sin pedir</h2>
                    <p>Toca un producto de la carta para abrir la cuenta.</p>
                  </div>
                ) : (
                  <>
                    <div className="ticket-lines">
                      {order.lines.map((line) => {
                        const product = products.find(
                          (item) => item.id === line.productId,
                        );
                        if (!product) return null;
                        const pending =
                          pendingLines.find((item) => item.id === line.id)
                            ?.quantity ?? 0;
                        const wasSent =
                          (line.fulfilledQuantity ?? 0) > 0 ||
                          orderTickets.some((ticket) =>
                            ticket.lines.some((item) => item.id === line.id),
                          );
                        const voided = adjustedLineQuantity(
                          order,
                          line.id,
                          "void",
                        );
                        const complimentary = adjustedLineQuantity(
                          order,
                          line.id,
                          "complimentary",
                        );
                        const billable = billableLineQuantity(order, line.id);
                        const adjustable = Math.max(
                          0,
                          line.quantity -
                            paidLineQuantity(order, line.id) -
                            voided -
                            complimentary,
                        );
                        return (
                          <div className="ticket-line-wrap" key={line.id}>
                            <div className="ticket-line">
                              <span
                                className={`line-accent cat-${product.category}`}
                              />
                              <div className="line-product">
                                <strong>{product.name}</strong>
                                {line.modifiers.length > 0 && (
                                  <span className="line-modifiers">
                                    {line.modifiers
                                      .map((modifier) => modifier.name)
                                      .join(" · ")}
                                  </span>
                                )}
                                <span className="line-state-row">
                                  {pending > 0 ? (
                                    <span className="line-pending">
                                      {pending} sin enviar
                                    </span>
                                  ) : (
                                    <span className="line-sent">
                                      {line.fulfilledQuantity
                                        ? "Ya servido"
                                        : "Enviado"}
                                    </span>
                                  )}
                                  {voided > 0 && (
                                    <span className="line-adjusted void">
                                      {voided} anul.
                                    </span>
                                  )}
                                  {complimentary > 0 && (
                                    <span className="line-adjusted comp">
                                      {complimentary} invit.
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="line-buttons">
                                <button
                                  className="line-config"
                                  disabled={wasSent}
                                  title={
                                    wasSent
                                      ? "Los artículos enviados conservan su configuración"
                                      : "Configurar artículo"
                                  }
                                  onClick={() => {
                                    setEditingLineId((id) =>
                                      id === line.id ? null : line.id,
                                    );
                                    setLineAction(null);
                                  }}
                                >
                                  <Settings2 size={14} />
                                </button>
                                <button
                                  className="line-operation"
                                  disabled={!adjustable}
                                  title="Anular o invitar unidades"
                                  onClick={() => {
                                    setLineAction((current) =>
                                      current?.lineId === line.id
                                        ? null
                                        : {
                                            lineId: line.id,
                                            type: "void",
                                            quantity: 1,
                                            reason: "",
                                          },
                                    );
                                    setEditingLineId(null);
                                  }}
                                >
                                  <Ban size={14} />
                                </button>
                              </div>
                              <div className="line-stepper">
                                <button
                                  onClick={() =>
                                    updateLine(
                                      order.id,
                                      line.id,
                                      line.quantity - 1,
                                    )
                                  }
                                >
                                  <Minus size={13} />
                                </button>
                                <strong>{line.quantity}</strong>
                                <button
                                  onClick={() =>
                                    updateLine(
                                      order.id,
                                      line.id,
                                      line.quantity + 1,
                                    )
                                  }
                                >
                                  <Plus size={13} />
                                </button>
                              </div>
                              <strong className="line-total">
                                {money.format(
                                  lineUnitPrice(line, products) * billable,
                                )}
                              </strong>
                            </div>
                            {editingLineId === line.id && !wasSent && (
                              <div className="line-config-panel">
                                {!!product.modifiers?.length && (
                                  <div className="line-config-section">
                                    <span>Extras</span>
                                    <div className="modifier-chips">
                                      {product.modifiers.map((modifier) => (
                                        <button
                                          className={
                                            line.modifiers.some(
                                              (item) =>
                                                item.name === modifier.name,
                                            )
                                              ? "active"
                                              : ""
                                          }
                                          key={modifier.name}
                                          onClick={() =>
                                            toggleLineModifier(
                                              order.id,
                                              line.id,
                                              modifier,
                                            )
                                          }
                                        >
                                          {modifier.name}
                                          {modifier.price > 0
                                            ? ` +${money.format(modifier.price)}`
                                            : ""}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {!!product.allergens?.length && (
                                  <div className="allergen-row">
                                    <AlertTriangle size={13} />
                                    <strong>Alérgenos:</strong>{" "}
                                    {product.allergens.join(", ")}
                                  </div>
                                )}
                                <label className="line-note-field">
                                  <span>Nota</span>
                                  <input
                                    value={line.note ?? ""}
                                    placeholder="Ej. sin cebolla, servir primero…"
                                    onChange={(event) =>
                                      setLineNote(
                                        order.id,
                                        line.id,
                                        event.target.value,
                                      )
                                    }
                                  />
                                </label>
                                <button
                                  className="line-config-done"
                                  onClick={() => setEditingLineId(null)}
                                >
                                  <Check size={14} /> Hecho
                                </button>
                              </div>
                            )}
                            {lineAction?.lineId === line.id && (
                              <div className="line-operation-panel">
                                <div className="operation-type">
                                  <button
                                    className={
                                      lineAction.type === "void"
                                        ? "active void"
                                        : ""
                                    }
                                    onClick={() =>
                                      setLineAction({
                                        ...lineAction,
                                        type: "void",
                                      })
                                    }
                                  >
                                    <Ban size={14} />
                                    <span>
                                      <strong>Anular</strong>
                                      <small>
                                        Error, devolución o incidencia
                                      </small>
                                    </span>
                                  </button>
                                  <button
                                    className={
                                      lineAction.type === "complimentary"
                                        ? "active comp"
                                        : ""
                                    }
                                    onClick={() =>
                                      setLineAction({
                                        ...lineAction,
                                        type: "complimentary",
                                      })
                                    }
                                  >
                                    <Gift size={14} />
                                    <span>
                                      <strong>Invitar</strong>
                                      <small>Cortesía sin alterar cocina</small>
                                    </span>
                                  </button>
                                </div>
                                <div className="operation-fields">
                                  <div className="compact-stepper">
                                    <button
                                      onClick={() =>
                                        setLineAction({
                                          ...lineAction,
                                          quantity: Math.max(
                                            1,
                                            lineAction.quantity - 1,
                                          ),
                                        })
                                      }
                                    >
                                      <Minus size={11} />
                                    </button>
                                    <strong>{lineAction.quantity}</strong>
                                    <button
                                      disabled={
                                        lineAction.quantity >= adjustable
                                      }
                                      onClick={() =>
                                        setLineAction({
                                          ...lineAction,
                                          quantity: Math.min(
                                            adjustable,
                                            lineAction.quantity + 1,
                                          ),
                                        })
                                      }
                                    >
                                      <Plus size={11} />
                                    </button>
                                  </div>
                                  <input
                                    autoFocus
                                    value={lineAction.reason}
                                    placeholder={
                                      lineAction.type === "void"
                                        ? "Motivo de la anulación…"
                                        : "Motivo de la invitación…"
                                    }
                                    onChange={(event) =>
                                      setLineAction({
                                        ...lineAction,
                                        reason: event.target.value,
                                      })
                                    }
                                  />
                                  <button
                                    disabled={!lineAction.reason.trim()}
                                    onClick={handleAdjustment}
                                  >
                                    <Check size={13} /> Registrar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {order && !paymentOpen && (
                <div className="ticket-notes">
                  <label>
                    <span>Nota para cocina</span>
                    <textarea
                      value={order.notes}
                      placeholder="Alergias, punto de la carne, orden de salida…"
                      onChange={(event) =>
                        setOrderNotes(order.id, event.target.value)
                      }
                    />
                  </label>
                </div>
              )}

              <footer className="ticket-footer">
                <div className="ticket-calculation">
                  <div>
                    <span>Subtotal</span>
                    <strong>{money.format(rawSubtotal)}</strong>
                  </div>
                  {order && (
                    <div className="discount-row">
                      <span>Descuento</span>
                      <span className="discount-options">
                        {[0, 5, 10].map((value) => (
                          <button
                            disabled={paid > 0}
                            title={
                              paid > 0
                                ? "El descuento queda bloqueado al registrar el primer pago"
                                : undefined
                            }
                            className={order.discount === value ? "active" : ""}
                            key={value}
                            onClick={() => setDiscount(order.id, value)}
                          >
                            {value}%
                          </button>
                        ))}
                      </span>
                      <strong>-{money.format(rawSubtotal - gross)}</strong>
                    </div>
                  )}
                  <div>
                    <span>IVA incluido</span>
                    <strong>{money.format(tax)}</strong>
                  </div>
                  {paid > 0 && (
                    <div className="paid-row">
                      <span>Ya cobrado</span>
                      <strong>-{money.format(paid)}</strong>
                    </div>
                  )}
                  <div className="grand-total">
                    <span>{paid > 0 ? "Pendiente" : "Total"}</span>
                    <strong>{money.format(remaining)}</strong>
                  </div>
                </div>

                {paymentOpen && order ? (
                  <div className="payment-box">
                    <div className="payment-heading">
                      <strong>Cobrar {selectedTable.name}</strong>
                      <button onClick={() => setPaymentOpen(false)}>
                        Cerrar
                      </button>
                    </div>
                    <div className="payment-view-tabs">
                      <button
                        className={paymentView === "items" ? "active" : ""}
                        onClick={() => setPaymentView("items")}
                      >
                        Por artículos
                      </button>
                      <button
                        className={paymentView === "equal" ? "active" : ""}
                        onClick={() => setPaymentView("equal")}
                      >
                        A partes iguales
                      </button>
                      <button
                        className={paymentView === "amount" ? "active" : ""}
                        onClick={() => setPaymentView("amount")}
                      >
                        Importe libre
                      </button>
                    </div>
                    <div className="payment-methods">
                      <button
                        className={paymentMethod === "card" ? "active" : ""}
                        onClick={() => setPaymentMethod("card")}
                      >
                        <CreditCard size={16} /> Tarjeta
                      </button>
                      <button
                        className={paymentMethod === "cash" ? "active" : ""}
                        onClick={() => setPaymentMethod("cash")}
                      >
                        <Banknote size={16} /> Efectivo
                      </button>
                      <button
                        className={paymentMethod === "split" ? "active" : ""}
                        onClick={() => setPaymentMethod("split")}
                      >
                        <WalletCards size={16} /> Mixto
                      </button>
                    </div>
                    {paymentView === "items" ? (
                      <div className="item-payment-view">
                        <div className="item-payment-list">
                          {order.lines.map((line) => {
                            const product = products.find(
                              (item) => item.id === line.productId,
                            );
                            if (!product) return null;
                            const paidQuantity = paidLineQuantity(
                              order,
                              line.id,
                            );
                            const available = Math.max(
                              0,
                              billableLineQuantity(order, line.id) -
                                paidQuantity,
                            );
                            const selected = selectedPaymentItems[line.id] ?? 0;
                            return (
                              <div
                                className={`payable-line ${available === 0 ? "settled" : ""}`}
                                key={line.id}
                              >
                                <div>
                                  <strong>{product.name}</strong>
                                  <small>
                                    {money.format(
                                      lineUnitPrice(line, products),
                                    )}{" "}
                                    ud.
                                    {paidQuantity > 0
                                      ? ` · ${paidQuantity} ya cobradas`
                                      : ""}
                                  </small>
                                </div>
                                <div className="payable-stepper">
                                  <button
                                    disabled={!selected}
                                    onClick={() =>
                                      setSelectedItemQuantity(
                                        line.id,
                                        selected - 1,
                                        available,
                                      )
                                    }
                                  >
                                    <Minus size={12} />
                                  </button>
                                  <strong>
                                    {selected}
                                    <small>/{available}</small>
                                  </strong>
                                  <button
                                    disabled={selected >= available}
                                    onClick={() =>
                                      setSelectedItemQuantity(
                                        line.id,
                                        selected + 1,
                                        available,
                                      )
                                    }
                                  >
                                    <Plus size={12} />
                                  </button>
                                </div>
                                <button
                                  className="select-all-items"
                                  disabled={!available}
                                  onClick={() =>
                                    setSelectedItemQuantity(
                                      line.id,
                                      selected === available ? 0 : available,
                                      available,
                                    )
                                  }
                                >
                                  {available ? (
                                    selected === available ? (
                                      "Quitar"
                                    ) : (
                                      "Todo"
                                    )
                                  ) : (
                                    <Check size={14} />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        <div className="selected-payment-total">
                          <span>Selección actual</span>
                          <strong>{money.format(selectedItemsTotal)}</strong>
                        </div>
                        {selectedItemsTotal > remaining + 0.01 && (
                          <p className="payment-selection-warning">
                            La selección supera el saldo pendiente. Reduce algún
                            artículo o usa importe libre.
                          </p>
                        )}
                        <button
                          className="confirm-payment"
                          disabled={
                            !selectedItemsTotal ||
                            selectedItemsTotal > remaining + 0.01
                          }
                          onClick={handleItemPayment}
                        >
                          <Check size={17} /> Cobrar artículos seleccionados ·{" "}
                          {money.format(selectedItemsTotal)}
                        </button>
                      </div>
                    ) : paymentView === "equal" ? (
                      <div className="equal-payment-view">
                        <div className="equal-parts">
                          <button
                            onClick={() =>
                              setSplitParts((parts) => Math.max(1, parts - 1))
                            }
                          >
                            <Minus size={14} />
                          </button>
                          <div>
                            <strong>{splitParts}</strong>
                            <small>partes pendientes</small>
                          </div>
                          <button
                            onClick={() =>
                              setSplitParts((parts) => Math.min(20, parts + 1))
                            }
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <div className="equal-share">
                          <span>Importe de esta parte</span>
                          <strong>
                            {money.format(remaining / splitParts)}
                          </strong>
                        </div>
                        <button
                          className="confirm-payment"
                          onClick={handleEqualPayment}
                        >
                          <Users size={17} /> Cobrar 1 de {splitParts} partes ·{" "}
                          {money.format(remaining / splitParts)}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="payment-amount">
                          <label>
                            <span>Importe</span>
                            <div>
                              <input
                                autoFocus
                                value={paymentAmount}
                                inputMode="decimal"
                                placeholder="0,00"
                                onChange={(event) =>
                                  setPaymentAmount(event.target.value)
                                }
                              />
                              <strong>€</strong>
                            </div>
                          </label>
                          <button
                            onClick={() =>
                              setPaymentAmount((remaining / 2).toFixed(2))
                            }
                          >
                            50%
                          </button>
                          <button
                            onClick={() =>
                              setPaymentAmount(remaining.toFixed(2))
                            }
                          >
                            Todo
                          </button>
                        </div>
                        <button
                          className="confirm-payment"
                          disabled={!paymentAmount}
                          onClick={handlePayment}
                        >
                          <Check size={17} /> Confirmar{" "}
                          {paymentAmount
                            ? money.format(
                                Number(paymentAmount.replace(",", ".")) || 0,
                              )
                            : "cobro"}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="ticket-actions">
                    <button
                      className="send-order"
                      disabled={!order || pendingItems === 0}
                      onClick={() => order && sendOrderToKitchen(order.id)}
                    >
                      {pendingItems
                        ? `Marchar ${pendingItems} ${pendingItems === 1 ? "artículo" : "artículos"}`
                        : orderTickets.length
                          ? "Todo marchado"
                          : "Nada que enviar"}
                    </button>
                    <button
                      className="charge-order"
                      disabled={!order?.lines.length}
                      onClick={() => {
                        setPaymentAmount(remaining.toFixed(2));
                        setSelectedPaymentItems({});
                        setSplitParts(Math.max(2, order?.covers ?? 2));
                        setPaymentView("items");
                        setPaymentOpen(true);
                      }}
                    >
                      Cobrar <strong>{money.format(remaining)}</strong>
                    </button>
                  </div>
                )}
              </footer>
            </>
          ) : (
            <div className="empty-ticket">
              <h2>No hay mesas en este espacio</h2>
            </div>
          )}
        </section>

        <aside className="catalog-panel">
          <div className="catalog-heading">
            <div className="seg">
              <button
                className={catalogMode === "menu" ? "active" : ""}
                onClick={() => setCatalogMode("menu")}
              >
                Carta
              </button>
              <button
                className={catalogMode === "stock" ? "active" : ""}
                onClick={() => setCatalogMode("stock")}
              >
                Stock
              </button>
            </div>
            <label className="catalog-search">
              <Search size={16} />
              <input
                value={query}
                placeholder="Buscar"
                aria-label="Buscar producto"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>
          <div className="category-strip">
            <button
              className={category === "all" ? "active" : ""}
              onClick={() => setCategory("all")}
            >
              Todos
            </button>
            {(Object.keys(categoryLabels) as ProductCategory[]).map((id) => (
              <button
                className={`cat-${id} ${category === id ? "active" : ""}`}
                key={id}
                onClick={() => setCategory(id)}
              >
                {categoryLabels[id]}
              </button>
            ))}
          </div>
          <div className={`product-grid ${catalogMode}`}>
            {visibleProducts.map((product) =>
              catalogMode === "menu" ? (
                <button
                  className={`product-card cat-${product.category}`}
                  disabled={
                    !product.available || product.stock <= 0 || !selectedTable
                  }
                  key={product.id}
                  onClick={() => handleAddProduct(product.id)}
                >
                  <strong>{product.name}</strong>
                  <span className="product-price">
                    {money.format(product.price)}
                  </span>
                  {product.stock <= product.minimumStock && (
                    <span className="product-low">Quedan {product.stock}</span>
                  )}
                </button>
              ) : (
                <div
                  className={`stock-card ${product.stock <= product.minimumStock ? "low" : ""}`}
                  key={product.id}
                >
                  <div>
                    <strong>{product.name}</strong>
                    <small>
                      Mínimo {product.minimumStock} ·{" "}
                      {product.available ? "en carta" : "fuera de carta"}
                    </small>
                  </div>
                  <div className="stock-control">
                    <button onClick={() => adjustStock(product.id, -1)}>
                      <Minus size={12} />
                    </button>
                    <strong>{product.stock}</strong>
                    <button onClick={() => adjustStock(product.id, 1)}>
                      <Plus size={12} />
                    </button>
                  </div>
                  <button
                    className={`availability-toggle ${product.available ? "on" : ""}`}
                    aria-label={`${product.available ? "Quitar de" : "Poner en"} carta: ${product.name}`}
                    onClick={() => toggleAvailability(product.id)}
                  >
                    <i />
                  </button>
                </div>
              ),
            )}
          </div>
        </aside>
      </div>
      {receiptOpen && order && selectedTable && (
        <div
          className="receipt-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del ticket"
        >
          <div className="receipt-modal">
            <div className="receipt-actions">
              <button onClick={() => setReceiptOpen(false)}>
                <X size={16} /> Cerrar
              </button>
              <button className="print-receipt" onClick={() => window.print()}>
                <Printer size={16} /> Imprimir ticket
              </button>
            </div>
            <article className="printable-receipt">
              <header>
                <h1>LA ESQUINA</h1>
                <p>Madrid</p>
                <small>{selectedTable.name}</small>
              </header>
              <div className="receipt-meta">
                <span>Cuenta {order.id.slice(0, 8).toUpperCase()}</span>
                <span>
                  {new Date(order.openedAt).toLocaleString("es-ES", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
                <span>{order.covers} comensales</span>
              </div>
              <div className="receipt-lines">
                {order.lines.map((line) => {
                  const product = products.find(
                    (item) => item.id === line.productId,
                  );
                  if (!product) return null;
                  const voided = adjustedLineQuantity(order, line.id, "void");
                  const complimentary = adjustedLineQuantity(
                    order,
                    line.id,
                    "complimentary",
                  );
                  return (
                    <div key={line.id}>
                      <span>
                        {line.quantity} × {product.name}
                        {line.modifiers.length ? (
                          <small>
                            {line.modifiers
                              .map((modifier) => modifier.name)
                              .join(", ")}
                          </small>
                        ) : null}
                      </span>
                      <strong>
                        {money.format(
                          lineUnitPrice(line, products) *
                            billableLineQuantity(order, line.id),
                        )}
                      </strong>
                      {voided > 0 && (
                        <em>
                          − {voided} anulada{voided === 1 ? "" : "s"}
                        </em>
                      )}
                      {complimentary > 0 && (
                        <em>
                          − {complimentary} invitada
                          {complimentary === 1 ? "" : "s"}
                        </em>
                      )}
                    </div>
                  );
                })}
              </div>
              {order.adjustments.length > 0 && (
                <div className="receipt-audit">
                  <strong>AJUSTES REGISTRADOS</strong>
                  {order.adjustments.map((adjustment) => {
                    const line = order.lines.find(
                      (item) => item.id === adjustment.lineId,
                    );
                    const product = products.find(
                      (item) => item.id === line?.productId,
                    );
                    return (
                      <span key={adjustment.id}>
                        {adjustment.type === "void"
                          ? "ANULACIÓN"
                          : "INVITACIÓN"}{" "}
                        · {adjustment.quantity} × {product?.name} ·{" "}
                        {adjustment.reason}
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="receipt-totals">
                <span>
                  Subtotal <strong>{money.format(rawSubtotal)}</strong>
                </span>
                {order.discount > 0 && (
                  <span>
                    Descuento {order.discount}%{" "}
                    <strong>−{money.format(rawSubtotal - gross)}</strong>
                  </span>
                )}
                <span>
                  IVA incluido <strong>{money.format(tax)}</strong>
                </span>
                {paid > 0 && (
                  <span>
                    Pagado <strong>−{money.format(paid)}</strong>
                  </span>
                )}
                <span className="receipt-grand">
                  {remaining > 0.01 ? "PENDIENTE" : "TOTAL"}{" "}
                  <strong>
                    {money.format(remaining > 0.01 ? remaining : gross)}
                  </strong>
                </span>
              </div>
              {order.payments.length > 0 && (
                <div className="receipt-payments">
                  <strong>PAGOS</strong>
                  {order.payments.map((payment) => (
                    <span key={payment.id}>
                      {payment.method === "card"
                        ? "Tarjeta"
                        : payment.method === "cash"
                          ? "Efectivo"
                          : "Mixto"}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                      <b>{money.format(payment.amount)}</b>
                    </span>
                  ))}
                </div>
              )}
              <footer>
                <strong>Gracias por su visita</strong>
                <span>Ticket de demostración, no válido como factura</span>
              </footer>
            </article>
          </div>
        </div>
      )}
    </main>
  );
}
