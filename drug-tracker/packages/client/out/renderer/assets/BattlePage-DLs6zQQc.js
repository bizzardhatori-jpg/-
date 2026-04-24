import { c as useAuthStore, d as useToast, o as useConfigStore } from "./useApi-CIXnY5xB.js";
import { A as renderList, C as nextTick, E as onUnmounted, I as watch, K as ref, L as withCtx, O as openBlock, R as withDirectives, S as inject, T as onMounted, Y as unref, _ as defineComponent, d as createBlock, dt as normalizeClass, f as createCommentVNode, ft as normalizeStyle, g as createVNode, h as createTextVNode, k as provide, l as computed, o as Fragment, p as createElementBlock, pt as toDisplayString, r as useRouter, u as createBaseVNode, w as onBeforeUnmount } from "./vue-router-i_QhZ-VQ.js";
import { a as vModelText, i as Transition, n as BaseButton_default, o as withKeys, r as useConfirmDialog, s as withModifiers, t as _plugin_vue_export_helper_default } from "./index-DpEjw08H.js";
import { a as useRoomStore, i as useDrugGridStore, n as useRoundReset, o as SOCKET_EVENTS, r as useOperationLog, t as useWebSocket } from "./useWebSocket-CAApbaC_.js";
//#region src/renderer/src/features/drug-grid/StatusBar.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$8 = {
	"data-testid": "status-bar",
	class: "flex items-center justify-between px-4 bg-header border-b border-grid"
};
var _hoisted_2$6 = ["role", "aria-live"];
var _hoisted_3$3 = { class: "hidden md:inline" };
var _hoisted_4$2 = { class: "md:hidden" };
var _hoisted_5$1 = { class: "text-secondary/60 hidden md:inline" };
var _hoisted_6 = { class: "text-secondary/60 md:hidden" };
var _hoisted_7 = {
	key: 0,
	class: "flex items-center gap-1.5 text-sm font-medium text-data"
};
var _hoisted_8 = { class: "hidden md:inline" };
var _hoisted_9 = { class: "md:hidden" };
//#endregion
//#region src/renderer/src/features/drug-grid/StatusBar.vue
var StatusBar_default = /* @__PURE__ */ defineComponent({
	__name: "StatusBar",
	setup(__props) {
		const { isConnected, connectionStatus, latency, socket } = useWebSocket();
		const roomStore = useRoomStore();
		const router = useRouter();
		const toast = useToast();
		const copied = ref(false);
		const actuallyConnected = computed(() => isConnected.value || socket.value?.connected === true);
		const statusText = computed(() => {
			if (actuallyConnected.value) return "实时同步中";
			if (connectionStatus.value === "reconnecting") return "重连中...";
			return "网络断开";
		});
		const statusRole = computed(() => actuallyConnected.value ? "status" : "alert");
		const statusAriaLive = computed(() => actuallyConnected.value ? "polite" : "assertive");
		const dotClass = computed(() => {
			if (actuallyConnected.value) return "bg-green-500";
			if (connectionStatus.value === "reconnecting") return "bg-yellow-500";
			return "bg-red-500";
		});
		async function copyRoomId() {
			if (!roomStore.roomId) return;
			try {
				await navigator.clipboard.writeText(roomStore.roomId);
				copied.value = true;
				setTimeout(() => {
					copied.value = false;
				}, 1500);
			} catch {
				toast.error("复制失败");
			}
		}
		function handleLeave() {
			if (!roomStore.roomId) return;
			socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: roomStore.roomId });
			roomStore.clearRoom();
			router.replace("/lobby");
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("header", _hoisted_1$8, [
				createBaseVNode("span", {
					role: statusRole.value,
					"aria-live": statusAriaLive.value,
					class: "flex items-center gap-1.5 text-secondary text-xs"
				}, [
					createBaseVNode("span", {
						class: normalizeClass(["inline-block w-2 h-2 rounded-full animate-pulse", dotClass.value]),
						"aria-hidden": "true"
					}, null, 2),
					createBaseVNode("span", _hoisted_3$3, toDisplayString(statusText.value), 1),
					createBaseVNode("span", _hoisted_4$2, toDisplayString(unref(connectionStatus) === "connected" ? "同步中" : statusText.value), 1),
					actuallyConnected.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [createBaseVNode("span", _hoisted_5$1, "· 延迟 " + toDisplayString(unref(latency) || "...") + "ms", 1), createBaseVNode("span", _hoisted_6, toDisplayString(unref(latency) || "...") + "ms", 1)], 64)) : createCommentVNode("", true)
				], 8, _hoisted_2$6),
				unref(roomStore).roomId ? (openBlock(), createElementBlock("span", _hoisted_7, [
					createBaseVNode("span", _hoisted_8, "房间 " + toDisplayString(unref(roomStore).roomId), 1),
					createBaseVNode("span", _hoisted_9, toDisplayString(unref(roomStore).roomId), 1),
					createBaseVNode("span", {
						class: "cursor-pointer text-xs transition-colors",
						style: { "color": "#58a6ff" },
						onClick: copyRoomId
					}, toDisplayString(copied.value ? "已复制" : "📋 复制"), 1)
				])) : createCommentVNode("", true),
				createBaseVNode("span", {
					class: "cursor-pointer text-xs font-medium transition-colors",
					style: { "color": "#f44336" },
					onClick: handleLeave
				}, [..._cache[0] || (_cache[0] = [createBaseVNode("span", { class: "hidden md:inline" }, "退出房间", -1), createBaseVNode("span", { class: "md:hidden" }, "退出", -1)])])
			]);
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
var _hoisted_1$7 = [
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
		const { socket, connectionStatus, isConnected } = useWebSocket();
		const gridNav = inject(GRID_NAV_KEY, void 0);
		const cellRef = ref();
		const isDisabled = computed(() => props.disabled || !(isConnected.value || socket.value?.connected) || store.isSyncing);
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
				class: normalizeClass(["relative group select-none flex items-center justify-center bg-cell text-base md:text-xl font-semibold tabular-nums border border-grid cursor-pointer min-h-[36px] md:min-h-[48px] focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-1 focus-visible:ring-offset-tactical focus-visible:outline-none", [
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
			}, " − ")) : createCommentVNode("", true)], 42, _hoisted_1$7);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/GridTargetRow.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$6 = { key: 1 };
var _hoisted_2$5 = { class: "items-center justify-center bg-header text-data text-sm font-bold border border-grid hidden md:flex min-h-[48px]" };
//#endregion
//#region src/renderer/src/features/drug-grid/GridTargetRow.vue
var GridTargetRow_default = /* @__PURE__ */ defineComponent({
	__name: "GridTargetRow",
	props: {
		targetIndex: {},
		targetName: {},
		isHost: { type: Boolean },
		drugCount: {}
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
			return openBlock(), createElementBlock(Fragment, null, [
				createBaseVNode("div", {
					role: "rowheader",
					class: normalizeClass(["sticky left-0 z-10 flex items-center justify-center bg-header text-data text-[11px] md:text-[13px] font-medium border border-grid min-h-[36px] md:min-h-[48px]", { "cursor-pointer hover:text-primary": __props.isHost && !isEditing.value }]),
					"data-testid": "target-name",
					onClick: startEdit
				}, [__props.isHost && isEditing.value ? withDirectives((openBlock(), createElementBlock("input", {
					key: 0,
					ref_key: "editInput",
					ref: editInput,
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => editValue.value = $event),
					class: "w-full h-full bg-transparent border border-input rounded-sm text-data text-[13px] font-medium text-center focus:border-focus focus:outline-none px-1",
					maxlength: "20",
					"data-testid": "target-name-input",
					onBlur: confirmEdit,
					onKeyup: [withKeys(confirmEdit, ["enter"]), withKeys(cancelEdit, ["escape"])]
				}, null, 544)), [[vModelText, editValue.value]]) : (openBlock(), createElementBlock("span", _hoisted_1$6, toDisplayString(__props.targetName), 1))], 2),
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
				createBaseVNode("div", _hoisted_2$5, toDisplayString(unref(rowTotalValue)), 1)
			], 64);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/DrugGrid.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$5 = {
	"data-testid": "grand-total",
	class: "items-center justify-center bg-header font-bold border border-grid hidden md:flex",
	style: {
		"min-height": "48px",
		"color": "#ffc107",
		"font-size": "16px"
	}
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
		const isCompact = ref(false);
		let mql = null;
		function updateCompact(e) {
			isCompact.value = !e.matches;
		}
		onMounted(() => {
			mql = window.matchMedia("(min-width: 800px)");
			isCompact.value = !mql.matches;
			mql.addEventListener("change", updateCompact);
		});
		onUnmounted(() => {
			mql?.removeEventListener("change", updateCompact);
		});
		const drugCount = computed(() => configStore.activeDrugColumns.length);
		const activeGridCols = computed(() => isCompact.value ? `60px repeat(${drugCount.value}, 1fr)` : `80px repeat(${drugCount.value}, 1fr) 1fr`);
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
				class: "w-full h-full overflow-auto bg-tactical",
				onKeydown: _cache[0] || (_cache[0] = (...args) => unref(gridNav).handleKeydown && unref(gridNav).handleKeydown(...args))
			}, [createBaseVNode("div", {
				class: "grid min-w-full",
				style: normalizeStyle({ gridTemplateColumns: activeGridCols.value })
			}, [
				_cache[1] || (_cache[1] = createBaseVNode("div", {
					role: "columnheader",
					class: "sticky top-0 left-0 z-30 flex items-center justify-center bg-header text-secondary text-[11px] md:text-[13px] font-medium border border-grid min-h-[36px] md:min-h-[48px]"
				}, null, -1)),
				(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).activeDrugColumns, (drug) => {
					return openBlock(), createElementBlock("div", {
						key: drug.key,
						role: "columnheader",
						class: "sticky top-0 z-20 flex items-center justify-center bg-header text-secondary text-[11px] md:text-[13px] font-medium border border-grid min-h-[36px] md:min-h-[48px]"
					}, toDisplayString(drug.name), 1);
				}), 128)),
				_cache[2] || (_cache[2] = createBaseVNode("div", {
					role: "columnheader",
					class: "sticky top-0 z-20 items-center justify-center bg-header text-secondary text-xs font-bold border border-grid hidden md:flex",
					style: { "min-height": "48px" }
				}, " 合计 ", -1)),
				(openBlock(true), createElementBlock(Fragment, null, renderList(displayTargetNames.value, (target, index) => {
					return openBlock(), createBlock(GridTargetRow_default, {
						key: index,
						"target-index": index,
						"target-name": target,
						"is-host": unref(roomStore).isCurrentUserHost,
						"drug-count": drugCount.value
					}, null, 8, [
						"target-index",
						"target-name",
						"is-host",
						"drug-count"
					]);
				}), 128)),
				_cache[3] || (_cache[3] = createBaseVNode("div", {
					class: "sticky left-0 z-10 items-center justify-center bg-header text-secondary text-xs font-bold border border-grid hidden md:flex",
					style: { "min-height": "48px" }
				}, " 全局 ", -1)),
				(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).activeDrugColumns, (drug) => {
					return openBlock(), createElementBlock("div", {
						key: "total-" + drug.key,
						"data-testid": "col-total",
						class: "items-center justify-center bg-header text-data text-sm font-bold border border-grid hidden md:flex",
						style: { "min-height": "48px" }
					}, toDisplayString(getColTotal(drug.key).value), 1);
				}), 128)),
				createBaseVNode("div", _hoisted_1$5, toDisplayString(grandTotalValue.value), 1)
			], 4)], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/OperationLog.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$4 = {
	"data-testid": "operation-log",
	"aria-live": "polite",
	"aria-relevant": "additions",
	class: "flex flex-col gap-0.5 overflow-y-auto max-h-full"
};
var _hoisted_2$4 = {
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
			return openBlock(), createElementBlock("div", _hoisted_1$4, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(logs), (log, i) => {
				return openBlock(), createElementBlock("div", {
					key: i,
					class: "text-[12px] leading-[1.4] text-[#8892a0] whitespace-nowrap truncate",
					"data-testid": "log-entry"
				}, " [" + toDisplayString(formatTime(log.timestamp)) + "] " + toDisplayString(log.username) + " 对 " + toDisplayString(log.targetName) + " 记录 " + toDisplayString(log.drugName) + toDisplayString(formatDelta(log.delta)), 1);
			}), 128)), unref(logs).length === 0 ? (openBlock(), createElementBlock("div", _hoisted_2$4, " 暂无操作记录 ")) : createCommentVNode("", true)]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/drug-grid/ControlBar.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$3 = {
	"data-testid": "control-bar",
	class: "items-center justify-between px-3 bg-header text-secondary"
};
var _hoisted_2$3 = { class: "flex-1 overflow-y-auto mr-3 op-log-scroll" };
var _hoisted_3$2 = ["disabled"];
var _hoisted_4$1 = {
	key: 1,
	"data-testid": "new-round-btn",
	disabled: "",
	class: "shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md opacity-50 cursor-not-allowed"
};
//#endregion
//#region src/renderer/src/features/drug-grid/ControlBar.vue
var ControlBar_default = /* @__PURE__ */ _plugin_vue_export_helper_default(/* @__PURE__ */ defineComponent({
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
			return openBlock(), createElementBlock("footer", _hoisted_1$3, [createBaseVNode("div", _hoisted_2$3, [createVNode(OperationLog_default)]), unref(roomStore).isCurrentUserHost ? (openBlock(), createElementBlock("button", {
				key: 0,
				"data-testid": "new-round-btn",
				disabled: unref(isResetting),
				class: "shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md hover:bg-danger/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed motion-reduce:transition-none",
				onClick: handleNewRound
			}, toDisplayString(unref(isResetting) ? "重置中..." : "开启新局"), 9, _hoisted_3$2)) : (openBlock(), createElementBlock("button", _hoisted_4$1, " 开启新局 "))]);
		};
	}
}), [["__scopeId", "data-v-a869a35b"]]);
//#endregion
//#region src/renderer/src/features/drug-grid/NetworkOverlay.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$2 = {
	key: 0,
	class: "absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/70",
	role: "alert",
	"aria-live": "assertive",
	"data-testid": "network-overlay"
};
var _hoisted_2$2 = { class: "text-lg text-white/90" };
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
				default: withCtx(() => [isVisible.value ? (openBlock(), createElementBlock("div", _hoisted_1$2, [_cache[0] || (_cache[0] = createBaseVNode("div", { class: "spinner mb-4" }, null, -1)), createBaseVNode("p", _hoisted_2$2, toDisplayString(overlayText.value), 1)])) : createCommentVNode("", true)]),
				_: 1
			});
		};
	}
}), [["__scopeId", "data-v-42eb99f9"]]);
//#endregion
//#region src/renderer/src/features/room/MemberSidebar.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = { class: "member-sidebar" };
var _hoisted_2$1 = { class: "sidebar-title" };
var _hoisted_3$1 = { class: "member-list" };
var _hoisted_4 = { class: "member-name" };
var _hoisted_5 = {
	key: 0,
	class: "host-badge"
};
//#endregion
//#region src/renderer/src/features/room/MemberSidebar.vue
var MemberSidebar_default = /* @__PURE__ */ _plugin_vue_export_helper_default(/* @__PURE__ */ defineComponent({
	__name: "MemberSidebar",
	setup(__props) {
		const roomStore = useRoomStore();
		const authStore = useAuthStore();
		const { socket } = useWebSocket();
		const { confirm } = useConfirmDialog();
		const isHost = computed(() => roomStore.members.some((m) => m.userId === authStore.userId && m.isHost));
		async function handleKick(targetUserId, targetUsername) {
			if (await confirm({
				title: "踢出成员",
				message: `确定要将「${targetUsername}」踢出房间吗？该成员本局将无法再次加入。`,
				confirmText: "踢出",
				confirmVariant: "danger"
			}) && socket.value && roomStore.roomId) socket.value.emit(SOCKET_EVENTS.MEMBER_KICK, {
				roomId: roomStore.roomId,
				targetUserId
			});
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("aside", _hoisted_1$1, [createBaseVNode("h3", _hoisted_2$1, " 成员 (" + toDisplayString(unref(roomStore).members.length) + ") ", 1), createBaseVNode("ul", _hoisted_3$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(roomStore).members, (member) => {
				return openBlock(), createElementBlock("li", {
					key: member.userId,
					class: normalizeClass(["member-item", { "is-kickable": isHost.value && member.userId !== unref(authStore).userId }])
				}, [
					createBaseVNode("span", { class: normalizeClass(["online-dot", member.isOnline ? "online" : "offline"]) }, null, 2),
					createBaseVNode("span", _hoisted_4, [createTextVNode(toDisplayString(member.username) + " ", 1), member.isHost ? (openBlock(), createElementBlock("span", _hoisted_5, "房主")) : createCommentVNode("", true)]),
					isHost.value && member.userId !== unref(authStore).userId ? (openBlock(), createBlock(BaseButton_default, {
						key: 0,
						size: "sm",
						variant: "secondary",
						class: "kick-btn",
						onClick: ($event) => handleKick(member.userId, member.username)
					}, {
						default: withCtx(() => [..._cache[0] || (_cache[0] = [createTextVNode(" 踢出 ", -1)])]),
						_: 1
					}, 8, ["onClick"])) : createCommentVNode("", true)
				], 2);
			}), 128))])]);
		};
	}
}), [["__scopeId", "data-v-5e8abdaa"]]);
//#endregion
//#region src/renderer/src/features/drug-grid/BattlePage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = { class: "flex flex-col h-screen overflow-hidden bg-tactical/95 md:bg-tactical text-data motion-reduce:transition-none" };
var _hoisted_2 = { class: "flex-1 overflow-hidden flex" };
var _hoisted_3 = { class: "flex-1 overflow-hidden relative" };
//#endregion
//#region src/renderer/src/features/drug-grid/BattlePage.vue
var BattlePage_default = /* @__PURE__ */ defineComponent({
	__name: "BattlePage",
	setup(__props) {
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1, [
				createVNode(StatusBar_default, { class: "shrink-0 h-8 md:h-12 transition-all" }),
				createBaseVNode("div", _hoisted_2, [createBaseVNode("main", _hoisted_3, [createVNode(DrugGrid_default), createVNode(NetworkOverlay_default)]), createVNode(MemberSidebar_default)]),
				createVNode(ControlBar_default, { class: "shrink-0 h-28 hidden md:flex" })
			]);
		};
	}
});
//#endregion
export { BattlePage_default as default };
