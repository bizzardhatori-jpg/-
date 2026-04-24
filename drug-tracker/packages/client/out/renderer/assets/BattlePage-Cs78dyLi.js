import { o as useConfigStore } from "./useApi--nBwO0FN.js";
import { A as renderList, C as nextTick, I as watch, K as ref, L as withCtx, O as openBlock, R as withDirectives, S as inject, Y as unref, _ as defineComponent, d as createBlock, dt as normalizeClass, f as createCommentVNode, g as createVNode, h as createTextVNode, k as provide, l as computed, o as Fragment, p as createElementBlock, pt as toDisplayString, u as createBaseVNode, w as onBeforeUnmount } from "./vue-router-i_QhZ-VQ.js";
import { a as withKeys, i as vModelText, n as useConfirmDialog, o as withModifiers, r as Transition, t as _plugin_vue_export_helper_default } from "./index-BZhxaUG5.js";
import { a as useRoomStore, i as useDrugGridStore, n as useRoundReset, o as SOCKET_EVENTS, r as useOperationLog, t as useWebSocket } from "./useWebSocket-DfA5irs8.js";
//#region src/renderer/src/features/drug-grid/StatusBar.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$8 = {
	"data-testid": "status-bar",
	class: "flex items-center px-3 bg-header text-secondary"
};
var _hoisted_2$6 = ["role", "aria-live"];
var _hoisted_3$3 = {
	key: 0,
	class: "ml-2 text-[11px] text-secondary/60"
};
//#endregion
//#region src/renderer/src/features/drug-grid/StatusBar.vue
var StatusBar_default = /* @__PURE__ */ defineComponent({
	__name: "StatusBar",
	setup(__props) {
		const { isConnected, connectionStatus, latency } = useWebSocket();
		const statusText = computed(() => {
			if (connectionStatus.value === "connected") return "实时同步中";
			if (connectionStatus.value === "reconnecting") return "重连中...";
			return "网络断开";
		});
		const statusRole = computed(() => connectionStatus.value === "connected" ? "status" : "alert");
		const statusAriaLive = computed(() => connectionStatus.value === "connected" ? "polite" : "assertive");
		const dotClass = computed(() => {
			if (connectionStatus.value === "connected") return "bg-green-500";
			if (connectionStatus.value === "reconnecting") return "bg-yellow-500";
			return "bg-red-500";
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("header", _hoisted_1$8, [createBaseVNode("span", {
				role: statusRole.value,
				"aria-live": statusAriaLive.value,
				class: "flex items-center gap-1.5 text-[13px]"
			}, [createBaseVNode("span", {
				class: normalizeClass(["inline-block w-2 h-2 rounded-full", dotClass.value]),
				"aria-hidden": "true"
			}, null, 2), createBaseVNode("span", null, toDisplayString(statusText.value), 1)], 8, _hoisted_2$6), unref(isConnected) && unref(latency) > 0 ? (openBlock(), createElementBlock("span", _hoisted_3$3, toDisplayString(unref(latency)) + "ms ", 1)) : createCommentVNode("", true)]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/GridHeader.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$7 = { class: "flex items-center gap-1" };
//#endregion
//#region src/renderer/src/features/drug-grid/GridHeader.vue
var GridHeader_default = /* @__PURE__ */ defineComponent({
	__name: "GridHeader",
	setup(__props) {
		const configStore = useConfigStore();
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$7, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).activeDrugColumns, (drug) => {
				return openBlock(), createElementBlock("div", {
					key: drug.key,
					role: "columnheader",
					"data-testid": "drug-column",
					class: "px-2 py-1 text-xs font-medium text-center rounded",
					style: {
						"background": "#30363d",
						"color": "#e6edf3",
						"min-width": "48px"
					}
				}, toDisplayString(drug.name), 1);
			}), 128))]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/useGridKeyboardNav.ts
var GRID_NAV_KEY = Symbol("gridNav");
function useGridKeyboardNav(rowCount, colCount) {
	const focusRow = ref(0);
	const focusCol = ref(0);
	function handleKeydown(e) {
		switch (e.key) {
			case "ArrowUp":
				e.preventDefault();
				if (focusRow.value > 0) focusRow.value--;
				break;
			case "ArrowDown":
				e.preventDefault();
				if (focusRow.value < rowCount() - 1) focusRow.value++;
				break;
			case "ArrowLeft":
				e.preventDefault();
				if (focusCol.value > 0) focusCol.value--;
				break;
			case "ArrowRight":
				e.preventDefault();
				if (focusCol.value < colCount() - 1) focusCol.value++;
				break;
		}
	}
	function syncFocus(row, col) {
		focusRow.value = row;
		focusCol.value = col;
	}
	function isFocused(row, col) {
		return focusRow.value === row && focusCol.value === col;
	}
	return {
		focusRow,
		focusCol,
		handleKeydown,
		syncFocus,
		isFocused
	};
}
//#endregion
//#region src/renderer/src/features/drug-grid/GridCell.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$6 = [
	"tabindex",
	"aria-label",
	"onKeydown"
];
//#endregion
//#region src/renderer/src/features/drug-grid/GridCell.vue
var GridCell_default = /* @__PURE__ */ defineComponent({
	__name: "GridCell",
	props: {
		targetIndex: {},
		drugKey: {},
		targetName: {},
		drugName: {},
		colIndex: {},
		disabled: { type: Boolean }
	},
	setup(__props) {
		const props = __props;
		const store = useDrugGridStore();
		const configStore = useConfigStore();
		const roomStore = useRoomStore();
		const { socket, connectionStatus } = useWebSocket();
		const gridNav = inject(GRID_NAV_KEY, void 0);
		const cellRef = ref();
		const isDisabled = computed(() => props.disabled || connectionStatus.value !== "connected" || store.isSyncing);
		const value = computed(() => store.gridData[`${props.targetIndex}:${props.drugKey}`] ?? 0);
		const tabindex = computed(() => gridNav?.isFocused(props.targetIndex, props.colIndex) ? 0 : -1);
		const ariaLabel = computed(() => `目标${props.targetName} 药品${props.drugName} 当前值${value.value}。按 Enter 键加一，按 Shift 加 Enter 键减一。`);
		const thresholdClass = computed(() => {
			if (value.value === 0) return "text-data";
			const max = configStore.getDrugMaxQuantity(props.drugKey);
			const pct = value.value / max * 100;
			if (pct >= 80) return "text-danger";
			if (pct >= 50) return "text-warn";
			return "text-data";
		});
		const animState = computed(() => store.cellAnimations[`${props.targetIndex}:${props.drugKey}`]);
		const animClass = ref("");
		let animTimer = null;
		const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		watch(animState, (state) => {
			if (!state) return;
			if (animTimer !== null) window.clearTimeout(animTimer);
			if (prefersReducedMotion) {
				animClass.value = "";
				store.clearAnimation(props.targetIndex, props.drugKey);
				return;
			}
			animClass.value = state.type === "self-flash" ? "animate-self-flash" : "animate-sync-pulse";
			const duration = state.type === "self-flash" ? 150 : 250;
			animTimer = window.setTimeout(() => {
				animClass.value = "";
				store.clearAnimation(props.targetIndex, props.drugKey);
				animTimer = null;
			}, duration);
		}, { deep: true });
		watch(() => gridNav?.isFocused(props.targetIndex, props.colIndex), (focused) => {
			if (focused) cellRef.value?.focus();
		});
		onBeforeUnmount(() => {
			if (animTimer !== null) window.clearTimeout(animTimer);
		});
		function handleClick(event) {
			if (isDisabled.value) return;
			const delta = event.shiftKey ? -1 : 1;
			store.triggerSelfFlash(props.targetIndex, props.drugKey);
			socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
				roomId: roomStore.roomId,
				targetIndex: props.targetIndex,
				drugKey: props.drugKey,
				delta
			});
		}
		function handleDecrement() {
			if (isDisabled.value) return;
			store.triggerSelfFlash(props.targetIndex, props.drugKey);
			socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
				roomId: roomStore.roomId,
				targetIndex: props.targetIndex,
				drugKey: props.drugKey,
				delta: -1
			});
		}
		function handleKeyIncrement() {
			if (isDisabled.value) return;
			store.triggerSelfFlash(props.targetIndex, props.drugKey);
			socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
				roomId: roomStore.roomId,
				targetIndex: props.targetIndex,
				drugKey: props.drugKey,
				delta: 1
			});
		}
		function handleKeyDecrement() {
			if (isDisabled.value) return;
			store.triggerSelfFlash(props.targetIndex, props.drugKey);
			socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
				roomId: roomStore.roomId,
				targetIndex: props.targetIndex,
				drugKey: props.drugKey,
				delta: -1
			});
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				ref_key: "cellRef",
				ref: cellRef,
				"data-testid": "grid-cell",
				role: "button",
				tabindex: tabindex.value,
				"aria-label": ariaLabel.value,
				class: normalizeClass(["relative group select-none flex items-center justify-center bg-cell font-semibold tabular-nums border border-grid cursor-pointer w-[var(--cell-size-compact)] h-[var(--cell-size-compact)] md:w-[var(--cell-size)] md:h-[var(--cell-size)] focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-1 focus-visible:ring-offset-tactical focus-visible:outline-none", [
					thresholdClass.value,
					animClass.value,
					isDisabled.value ? "pointer-events-none opacity-50" : "hover:bg-cell-hover"
				]]),
				onClick: handleClick,
				onFocus: _cache[0] || (_cache[0] = ($event) => unref(gridNav)?.syncFocus(props.targetIndex, props.colIndex)),
				onKeydown: [
					withKeys(withModifiers(handleKeyIncrement, ["prevent"]), ["enter"]),
					withKeys(withModifiers(handleKeyIncrement, ["prevent"]), ["space"]),
					withKeys(withModifiers(handleKeyDecrement, ["shift", "prevent"]), ["enter"])
				]
			}, [createTextVNode(toDisplayString(value.value) + " ", 1), !isDisabled.value ? (openBlock(), createElementBlock("div", {
				key: 0,
				"data-testid": "minus-hotzone",
				class: "absolute bottom-0 right-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity motion-reduce:transition-none bg-gray-500/50 rounded-tl text-xs cursor-pointer",
				style: {
					width: "var(--undo-hotzone)",
					height: "var(--undo-hotzone)"
				},
				onClick: withModifiers(handleDecrement, ["stop"])
			}, " − ")) : createCommentVNode("", true)], 42, _hoisted_1$6);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/GridTargetRow.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$5 = {
	class: "flex items-center",
	"data-testid": "grid-target-row",
	role: "row"
};
var _hoisted_2$5 = { key: 1 };
var _hoisted_3$2 = {
	class: "flex items-center justify-center shrink-0 bg-header text-data text-xs font-bold border border-grid w-[var(--cell-size-compact)] h-[var(--cell-size-compact)] md:w-[var(--cell-size)] md:h-[var(--cell-size)] hidden md:flex",
	"data-testid": "row-total"
};
//#endregion
//#region src/renderer/src/features/drug-grid/GridTargetRow.vue
var GridTargetRow_default = /* @__PURE__ */ defineComponent({
	__name: "GridTargetRow",
	props: {
		targetIndex: {},
		targetName: {},
		isHost: { type: Boolean }
	},
	setup(__props) {
		const props = __props;
		const configStore = useConfigStore();
		const drugGridStore = useDrugGridStore();
		const roomStore = useRoomStore();
		const { socket } = useWebSocket();
		const rowTotalValue = drugGridStore.rowTotal(props.targetIndex);
		const isEditing = ref(false);
		const editValue = ref("");
		const editInput = ref(null);
		function startEdit() {
			if (!props.isHost) return;
			isEditing.value = true;
			editValue.value = props.targetName;
			nextTick(() => {
				editInput.value?.focus();
				editInput.value?.select();
			});
		}
		function confirmEdit() {
			if (!isEditing.value) return;
			isEditing.value = false;
			const trimmed = editValue.value.trim();
			if (!trimmed || trimmed === props.targetName) return;
			if (!socket.value?.connected || !roomStore.roomId) return;
			socket.value.emit(SOCKET_EVENTS.TARGET_UPDATE, {
				roomId: roomStore.roomId,
				targetIndex: props.targetIndex,
				newName: trimmed
			});
		}
		function cancelEdit() {
			isEditing.value = false;
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$5, [
				createBaseVNode("div", {
					role: "rowheader",
					class: normalizeClass(["sticky left-0 z-10 flex items-center justify-center shrink-0 bg-header text-data text-xs font-medium border border-grid w-[var(--target-col-width)] h-[var(--cell-size-compact)] md:h-[var(--cell-size)]", { "cursor-pointer hover:text-primary": __props.isHost && !isEditing.value }]),
					"data-testid": "target-name",
					onClick: startEdit
				}, [__props.isHost && isEditing.value ? withDirectives((openBlock(), createElementBlock("input", {
					key: 0,
					ref_key: "editInput",
					ref: editInput,
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => editValue.value = $event),
					class: "w-full h-full bg-transparent border border-input rounded-sm text-data text-xs font-medium text-center focus:border-focus focus:outline-none px-1",
					maxlength: "20",
					"data-testid": "target-name-input",
					onBlur: confirmEdit,
					onKeyup: [withKeys(confirmEdit, ["enter"]), withKeys(cancelEdit, ["escape"])]
				}, null, 544)), [[vModelText, editValue.value]]) : (openBlock(), createElementBlock("span", _hoisted_2$5, toDisplayString(__props.targetName), 1))], 2),
				(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).activeDrugColumns, (drug, colIdx) => {
					return openBlock(), createBlock(GridCell_default, {
						key: drug.key,
						"target-index": __props.targetIndex,
						"drug-key": drug.key,
						"target-name": __props.targetName,
						"drug-name": drug.name,
						"col-index": colIdx
					}, null, 8, [
						"target-index",
						"drug-key",
						"target-name",
						"drug-name",
						"col-index"
					]);
				}), 128)),
				createBaseVNode("div", _hoisted_3$2, toDisplayString(unref(rowTotalValue)), 1)
			]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/DrugGrid.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$4 = {
	class: "flex items-center sticky top-0 z-20 bg-header",
	role: "row"
};
var _hoisted_2$4 = {
	class: "items-center sticky bottom-0 bg-header hidden md:flex",
	"data-testid": "stats-row",
	role: "row"
};
var _hoisted_3$1 = {
	class: "flex items-center justify-center shrink-0 bg-header text-data text-xs font-bold border border-grid w-[var(--cell-size)] h-[var(--cell-size)]",
	"data-testid": "grand-total"
};
//#endregion
//#region src/renderer/src/features/drug-grid/DrugGrid.vue
var DrugGrid_default = /* @__PURE__ */ defineComponent({
	__name: "DrugGrid",
	setup(__props) {
		const configStore = useConfigStore();
		const drugGridStore = useDrugGridStore();
		const roomStore = useRoomStore();
		const displayTargetNames = computed(() => {
			if (roomStore.targetNames.length > 0) return roomStore.targetNames;
			return configStore.currentTemplate.targets;
		});
		const gridNav = useGridKeyboardNav(() => displayTargetNames.value.length, () => configStore.activeDrugColumns.length);
		provide(GRID_NAV_KEY, gridNav);
		const colTotals = /* @__PURE__ */ new Map();
		function getColTotal(drugKey) {
			if (!colTotals.has(drugKey)) colTotals.set(drugKey, drugGridStore.colTotal(drugKey));
			return colTotals.get(drugKey);
		}
		const grandTotalValue = computed(() => {
			let sum = 0;
			for (const val of Object.values(drugGridStore.gridData)) sum += val;
			return sum;
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				"data-testid": "drug-grid",
				role: "grid",
				"aria-label": "药品消耗记录网格",
				class: "w-full h-full overflow-x-auto overflow-y-auto bg-tactical",
				onKeydown: _cache[0] || (_cache[0] = (...args) => unref(gridNav).handleKeydown && unref(gridNav).handleKeydown(...args))
			}, [
				createBaseVNode("div", _hoisted_1$4, [
					_cache[1] || (_cache[1] = createBaseVNode("div", {
						role: "columnheader",
						class: "sticky left-0 z-30 flex items-center justify-center shrink-0 bg-header text-secondary text-xs border border-grid w-[var(--target-col-width)] h-[var(--cell-size-compact)] md:h-[var(--cell-size)]"
					}, " 目标 ", -1)),
					createVNode(GridHeader_default),
					_cache[2] || (_cache[2] = createBaseVNode("div", {
						role: "columnheader",
						class: "flex items-center justify-center shrink-0 bg-header text-secondary text-xs font-bold border border-grid w-[var(--cell-size-compact)] h-[var(--cell-size-compact)] md:w-[var(--cell-size)] md:h-[var(--cell-size)] hidden md:flex"
					}, " 合计 ", -1))
				]),
				(openBlock(true), createElementBlock(Fragment, null, renderList(displayTargetNames.value, (target, index) => {
					return openBlock(), createBlock(GridTargetRow_default, {
						key: index,
						"target-index": index,
						"target-name": target,
						"is-host": unref(roomStore).isCurrentUserHost
					}, null, 8, [
						"target-index",
						"target-name",
						"is-host"
					]);
				}), 128)),
				createBaseVNode("div", _hoisted_2$4, [
					_cache[3] || (_cache[3] = createBaseVNode("div", { class: "sticky left-0 z-10 flex items-center justify-center shrink-0 bg-header text-secondary text-xs font-bold border border-grid w-[var(--target-col-width)] h-[var(--cell-size)]" }, " 合计 ", -1)),
					(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).activeDrugColumns, (drug) => {
						return openBlock(), createElementBlock("div", {
							key: drug.key,
							"data-testid": "col-total",
							class: "flex items-center justify-center bg-header text-data text-xs font-bold border border-grid w-[var(--cell-size)] h-[var(--cell-size)]"
						}, toDisplayString(getColTotal(drug.key).value), 1);
					}), 128)),
					createBaseVNode("div", _hoisted_3$1, toDisplayString(grandTotalValue.value), 1)
				])
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/OperationLog.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$3 = {
	"data-testid": "operation-log",
	"aria-live": "polite",
	"aria-relevant": "additions",
	class: "flex flex-col gap-0.5 overflow-y-auto max-h-full"
};
var _hoisted_2$3 = {
	key: 0,
	class: "text-[12px] text-[#4a5568]"
};
//#endregion
//#region src/renderer/src/features/drug-grid/OperationLog.vue
var OperationLog_default = /* @__PURE__ */ defineComponent({
	__name: "OperationLog",
	setup(__props) {
		const { logs } = useOperationLog();
		function formatTime(date) {
			return date.toTimeString().slice(0, 8);
		}
		function formatDelta(delta) {
			return delta > 0 ? "+1" : "-1";
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$3, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(logs), (log, i) => {
				return openBlock(), createElementBlock("div", {
					key: i,
					class: "text-[12px] leading-[1.4] text-[#8892a0] whitespace-nowrap truncate",
					"data-testid": "log-entry"
				}, " [" + toDisplayString(formatTime(log.timestamp)) + "] " + toDisplayString(log.username) + " 对 " + toDisplayString(log.targetName) + " 记录 " + toDisplayString(log.drugName) + toDisplayString(formatDelta(log.delta)), 1);
			}), 128)), unref(logs).length === 0 ? (openBlock(), createElementBlock("div", _hoisted_2$3, " 暂无操作记录 ")) : createCommentVNode("", true)]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/ControlBar.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$2 = {
	"data-testid": "control-bar",
	class: "items-center justify-between px-3 bg-header text-secondary"
};
var _hoisted_2$2 = { class: "flex-1 overflow-hidden mr-3" };
var _hoisted_3 = ["disabled"];
var _hoisted_4 = {
	key: 1,
	"data-testid": "new-round-btn",
	disabled: "",
	class: "shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md opacity-50 cursor-not-allowed"
};
//#endregion
//#region src/renderer/src/features/drug-grid/ControlBar.vue
var ControlBar_default = /* @__PURE__ */ defineComponent({
	__name: "ControlBar",
	setup(__props) {
		const roomStore = useRoomStore();
		const { confirm } = useConfirmDialog();
		const { socket } = useWebSocket();
		const { isResetting, startReset } = useRoundReset();
		async function handleNewRound() {
			if (!await confirm({
				title: "开启新局",
				message: "确认清空所有记药数据？此操作不可撤销。",
				confirmText: "确认清空",
				confirmVariant: "danger"
			})) return;
			startReset();
			socket.value?.emit(SOCKET_EVENTS.ROUND_RESET, { roomId: roomStore.roomId });
			setTimeout(() => {
				isResetting.value = false;
			}, 5e3);
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("footer", _hoisted_1$2, [createBaseVNode("div", _hoisted_2$2, [createVNode(OperationLog_default)]), unref(roomStore).isCurrentUserHost ? (openBlock(), createElementBlock("button", {
				key: 0,
				"data-testid": "new-round-btn",
				disabled: unref(isResetting),
				class: "shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md hover:bg-danger/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed motion-reduce:transition-none",
				onClick: handleNewRound
			}, toDisplayString(unref(isResetting) ? "重置中..." : "开启新局"), 9, _hoisted_3)) : (openBlock(), createElementBlock("button", _hoisted_4, " 开启新局 "))]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/NetworkOverlay.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = {
	key: 0,
	class: "absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/70",
	role: "alert",
	"aria-live": "assertive",
	"data-testid": "network-overlay"
};
var _hoisted_2$1 = { class: "text-lg text-white/90" };
//#endregion
//#region src/renderer/src/features/drug-grid/NetworkOverlay.vue
var NetworkOverlay_default = /* @__PURE__ */ _plugin_vue_export_helper_default(/* @__PURE__ */ defineComponent({
	__name: "NetworkOverlay",
	setup(__props) {
		const { connectionStatus } = useWebSocket();
		const drugGridStore = useDrugGridStore();
		const isVisible = computed(() => connectionStatus.value === "reconnecting" || connectionStatus.value === "disconnected" || drugGridStore.isSyncing);
		const overlayText = computed(() => {
			if (connectionStatus.value !== "connected") return "网络断开，正在重连...";
			if (drugGridStore.isSyncing) return "正在同步数据...";
			return "";
		});
		return (_ctx, _cache) => {
			return openBlock(), createBlock(Transition, { name: "overlay" }, {
				default: withCtx(() => [isVisible.value ? (openBlock(), createElementBlock("div", _hoisted_1$1, [_cache[0] || (_cache[0] = createBaseVNode("div", { class: "spinner mb-4" }, null, -1)), createBaseVNode("p", _hoisted_2$1, toDisplayString(overlayText.value), 1)])) : createCommentVNode("", true)]),
				_: 1
			});
		};
	}
}), [["__scopeId", "data-v-42eb99f9"]]);
//#endregion
//#region src/renderer/src/features/drug-grid/BattlePage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = { class: "flex flex-col h-screen overflow-hidden bg-tactical/95 md:bg-tactical text-data motion-reduce:transition-none" };
var _hoisted_2 = { class: "flex-1 overflow-hidden relative" };
//#endregion
//#region src/renderer/src/features/drug-grid/BattlePage.vue
var BattlePage_default = /* @__PURE__ */ defineComponent({
	__name: "BattlePage",
	setup(__props) {
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1, [
				createVNode(StatusBar_default, { class: "shrink-0 h-8 md:h-12 transition-all" }),
				createBaseVNode("main", _hoisted_2, [createVNode(DrugGrid_default), createVNode(NetworkOverlay_default)]),
				createVNode(ControlBar_default, { class: "shrink-0 h-16 hidden md:flex" })
			]);
		};
	}
});
//#endregion
export { BattlePage_default as default };
