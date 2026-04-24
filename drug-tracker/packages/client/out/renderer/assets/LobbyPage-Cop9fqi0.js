import { c as useAuthStore, d as useToast, n as useApi, o as useConfigStore, r as router } from "./useApi--nBwO0FN.js";
import { A as renderList, E as onUnmounted, K as ref, O as openBlock, R as withDirectives, T as onMounted, Y as unref, _ as defineComponent, d as createBlock, dt as normalizeClass, f as createCommentVNode, g as createVNode, h as createTextVNode, l as computed, o as Fragment, p as createElementBlock, pt as toDisplayString, r as useRouter, u as createBaseVNode } from "./vue-router-i_QhZ-VQ.js";
import { i as vModelText, o as withModifiers, t as _plugin_vue_export_helper_default } from "./index-BZhxaUG5.js";
import { a as useRoomStore, o as SOCKET_EVENTS, t as useWebSocket } from "./useWebSocket-DfA5irs8.js";
//#region ../shared/src/utils/validators.ts
/** 校验房间号：4-6位纯数字 */
function isValidRoomId(id) {
	return /^\d{4,6}$/.test(id);
}
/** 校验房间密码：4-8位纯数字 */
function isValidRoomPassword(password) {
	return /^\d{4,8}$/.test(password);
}
//#endregion
//#region src/renderer/src/shared/components/VipStatusBadge.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$7 = {
	key: 0,
	class: "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-500/20 text-amber-400"
};
//#endregion
//#region src/renderer/src/shared/components/VipStatusBadge.vue
var VipStatusBadge_default = /* @__PURE__ */ defineComponent({
	__name: "VipStatusBadge",
	setup(__props) {
		const authStore = useAuthStore();
		return (_ctx, _cache) => {
			return unref(authStore).isVip && !unref(authStore).isVipExpired ? (openBlock(), createElementBlock("span", _hoisted_1$7, " VIP " + toDisplayString(unref(authStore).vipDisplayStatus), 1)) : createCommentVNode("", true);
		};
	}
});
//#endregion
//#region src/renderer/src/features/settings/DrugTemplateEditor.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$6 = { class: "fixed inset-0 z-50 flex items-center justify-center bg-black/50" };
var _hoisted_2$5 = { class: "bg-gray-800 rounded-lg p-6 w-96 max-h-[80vh] overflow-y-auto" };
var _hoisted_3$4 = { class: "mb-4" };
var _hoisted_4$3 = { class: "space-y-2" };
var _hoisted_5$3 = ["onUpdate:modelValue", "placeholder"];
var _hoisted_6 = { class: "mb-4" };
var _hoisted_7 = { class: "space-y-1" };
var _hoisted_8 = ["checked", "onChange"];
var _hoisted_9 = { class: "text-sm text-gray-200" };
var _hoisted_10 = {
	key: 0,
	class: "mb-4"
};
var _hoisted_11 = { class: "space-y-1" };
var _hoisted_12 = { class: "text-sm text-gray-200" };
var _hoisted_13 = { class: "flex gap-1" };
var _hoisted_14 = ["disabled", "onClick"];
var _hoisted_15 = ["disabled", "onClick"];
//#endregion
//#region src/renderer/src/features/settings/DrugTemplateEditor.vue
var DrugTemplateEditor_default = /* @__PURE__ */ defineComponent({
	__name: "DrugTemplateEditor",
	emits: ["close"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const configStore = useConfigStore();
		const editDrugs = ref([...configStore.currentTemplate.drugs]);
		const editTargets = ref([...configStore.currentTemplate.targets]);
		function isDrugSelected(key) {
			return editDrugs.value.includes(key);
		}
		function toggleDrug(key) {
			const idx = editDrugs.value.indexOf(key);
			if (idx >= 0) editDrugs.value.splice(idx, 1);
			else editDrugs.value.push(key);
		}
		function moveUp(index) {
			if (index <= 0) return;
			const arr = editDrugs.value;
			[arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
		}
		function moveDown(index) {
			const arr = editDrugs.value;
			if (index >= arr.length - 1) return;
			[arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
		}
		function handleSave() {
			configStore.updateTemplate({
				drugs: [...editDrugs.value],
				targets: [...editTargets.value]
			});
			emit("close");
		}
		function handleCancel() {
			emit("close");
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$6, [createBaseVNode("div", _hoisted_2$5, [
				_cache[3] || (_cache[3] = createBaseVNode("h2", { class: "text-lg font-bold text-white mb-4" }, "编辑模板", -1)),
				createBaseVNode("div", _hoisted_3$4, [_cache[0] || (_cache[0] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "目标称呼", -1)), createBaseVNode("div", _hoisted_4$3, [(openBlock(true), createElementBlock(Fragment, null, renderList(editTargets.value, (_, idx) => {
					return withDirectives((openBlock(), createElementBlock("input", {
						key: idx,
						"onUpdate:modelValue": ($event) => editTargets.value[idx] = $event,
						type: "text",
						class: "w-full px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:border-blue-500 focus:outline-none",
						placeholder: `目标 ${idx + 1}`
					}, null, 8, _hoisted_5$3)), [[vModelText, editTargets.value[idx]]]);
				}), 128))])]),
				createBaseVNode("div", _hoisted_6, [_cache[1] || (_cache[1] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "可用药品", -1)), createBaseVNode("div", _hoisted_7, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).drugDictionary, (drug) => {
					return openBlock(), createElementBlock("label", {
						key: drug.key,
						class: "flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer"
					}, [createBaseVNode("input", {
						type: "checkbox",
						checked: isDrugSelected(drug.key),
						class: "rounded",
						onChange: ($event) => toggleDrug(drug.key)
					}, null, 40, _hoisted_8), createBaseVNode("span", _hoisted_9, toDisplayString(drug.name), 1)]);
				}), 128))])]),
				editDrugs.value.length > 0 ? (openBlock(), createElementBlock("div", _hoisted_10, [_cache[2] || (_cache[2] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "药品顺序", -1)), createBaseVNode("div", _hoisted_11, [(openBlock(true), createElementBlock(Fragment, null, renderList(editDrugs.value, (drugKey, idx) => {
					return openBlock(), createElementBlock("div", {
						key: drugKey,
						class: "flex items-center justify-between px-2 py-1 rounded bg-gray-700"
					}, [createBaseVNode("span", _hoisted_12, toDisplayString(unref(configStore).drugDictionary.find((d) => d.key === drugKey)?.name ?? drugKey), 1), createBaseVNode("div", _hoisted_13, [createBaseVNode("button", {
						disabled: idx === 0,
						class: "px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed",
						onClick: ($event) => moveUp(idx)
					}, " ↑ ", 8, _hoisted_14), createBaseVNode("button", {
						disabled: idx === editDrugs.value.length - 1,
						class: "px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed",
						onClick: ($event) => moveDown(idx)
					}, " ↓ ", 8, _hoisted_15)])]);
				}), 128))])])) : createCommentVNode("", true),
				createBaseVNode("div", { class: "flex justify-end gap-2 pt-2 border-t border-gray-700" }, [createBaseVNode("button", {
					class: "px-4 py-1.5 text-sm rounded bg-gray-600 text-gray-300 hover:bg-gray-500",
					onClick: handleCancel
				}, " 取消 "), createBaseVNode("button", {
					class: "px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-500",
					onClick: handleSave
				}, " 保存 ")])
			])]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/room/UserProfilePanel.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$5 = {
	class: "p-4 rounded-lg",
	style: { "background": "#161b22" }
};
var _hoisted_2$4 = { class: "flex items-center gap-3" };
var _hoisted_3$3 = {
	class: "w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0",
	style: {
		"background": "#30363d",
		"color": "#e6edf3"
	}
};
var _hoisted_4$2 = { class: "min-w-0" };
var _hoisted_5$2 = {
	class: "text-sm font-medium truncate",
	style: { "color": "#e6edf3" }
};
//#endregion
//#region src/renderer/src/features/room/UserProfilePanel.vue
var UserProfilePanel_default = /* @__PURE__ */ defineComponent({
	__name: "UserProfilePanel",
	setup(__props) {
		const authStore = useAuthStore();
		const showTemplateEditor = ref(false);
		const initial = computed(() => {
			const name = authStore.user?.username;
			return name ? name.charAt(0).toUpperCase() : "?";
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$5, [
				createBaseVNode("div", _hoisted_2$4, [createBaseVNode("div", _hoisted_3$3, toDisplayString(initial.value), 1), createBaseVNode("div", _hoisted_4$2, [createBaseVNode("p", _hoisted_5$2, toDisplayString(unref(authStore).user?.username || "未知用户"), 1), createVNode(VipStatusBadge_default)])]),
				createBaseVNode("button", {
					class: "mt-3 w-full px-3 py-1.5 text-xs rounded bg-gray-700 text-gray-300 hover:bg-gray-600",
					onClick: _cache[0] || (_cache[0] = ($event) => showTemplateEditor.value = true)
				}, " 设置模板 "),
				showTemplateEditor.value ? (openBlock(), createBlock(DrugTemplateEditor_default, {
					key: 0,
					onClose: _cache[1] || (_cache[1] = ($event) => showTemplateEditor.value = false)
				})) : createCommentVNode("", true)
			]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/room/JoinRoomCard.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$4 = { class: "flex flex-col gap-1" };
var _hoisted_2$3 = {
	key: 0,
	class: "text-xs",
	style: { "color": "#f85149" }
};
var _hoisted_3$2 = { class: "flex flex-col gap-1" };
var _hoisted_4$1 = {
	key: 0,
	class: "text-xs",
	style: { "color": "#f85149" }
};
var _hoisted_5$1 = ["disabled"];
//#endregion
//#region src/renderer/src/features/room/JoinRoomCard.vue
var JoinRoomCard_default = /* @__PURE__ */ defineComponent({
	__name: "JoinRoomCard",
	setup(__props) {
		const apiClient = useApi();
		const { socket } = useWebSocket();
		const roomStore = useRoomStore();
		const toast = useToast();
		const roomId = ref("");
		const password = ref("");
		const roomIdError = ref("");
		const passwordError = ref("");
		const loading = ref(false);
		function validateRoomId() {
			if (!roomId.value) {
				roomIdError.value = "";
				return;
			}
			roomIdError.value = isValidRoomId(roomId.value) ? "" : "房间号为4-6位数字";
		}
		function validatePassword() {
			if (!password.value) {
				passwordError.value = "";
				return;
			}
			passwordError.value = isValidRoomPassword(password.value) ? "" : "密码为4-8位数字";
		}
		async function handleJoin() {
			validateRoomId();
			validatePassword();
			if (!roomId.value || !password.value) {
				toast.error("请填写房间号和密码");
				return;
			}
			if (roomIdError.value || passwordError.value) return;
			loading.value = true;
			try {
				const res = await apiClient.post("/api/rooms/join", {
					roomId: roomId.value,
					password: password.value
				});
				roomStore.setRoom(res.data.data.roomId, res.data.data.members);
				socket.value?.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: roomId.value });
				router.replace("/battle");
			} catch (err) {
				const message = err instanceof Error ? err.message : "加入房间失败";
				toast.error(message);
			} finally {
				loading.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				class: "w-72 rounded-lg p-6 flex flex-col gap-4 transition-colors duration-200",
				style: {
					"background": "#161b22",
					"border": "1px solid #30363d"
				},
				onMouseenter: _cache[6] || (_cache[6] = ($event) => $event.currentTarget.style.background = "#1c2333"),
				onMouseleave: _cache[7] || (_cache[7] = ($event) => $event.currentTarget.style.background = "#161b22")
			}, [
				_cache[8] || (_cache[8] = createBaseVNode("h3", {
					class: "text-center font-medium",
					style: {
						"color": "#e6edf3",
						"font-size": "16px"
					}
				}, " 加入房间 ", -1)),
				createBaseVNode("div", _hoisted_1$4, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => roomId.value = $event),
					type: "text",
					maxlength: "6",
					placeholder: "房间号（4-6位数字）",
					class: "w-full px-3 py-2 rounded text-sm outline-none transition-colors",
					style: {
						"background": "#0d1117",
						"border": "1px solid #30363d",
						"color": "#e6edf3"
					},
					onBlur: validateRoomId,
					onFocus: _cache[1] || (_cache[1] = ($event) => $event.target.style.borderColor = "#58a6ff"),
					onFocusout: _cache[2] || (_cache[2] = ($event) => $event.target.style.borderColor = "#30363d")
				}, null, 544), [[vModelText, roomId.value]]), roomIdError.value ? (openBlock(), createElementBlock("span", _hoisted_2$3, toDisplayString(roomIdError.value), 1)) : createCommentVNode("", true)]),
				createBaseVNode("div", _hoisted_3$2, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => password.value = $event),
					type: "password",
					maxlength: "8",
					placeholder: "密码（4-8位数字）",
					class: "w-full px-3 py-2 rounded text-sm outline-none transition-colors",
					style: {
						"background": "#0d1117",
						"border": "1px solid #30363d",
						"color": "#e6edf3"
					},
					onBlur: validatePassword,
					onFocus: _cache[4] || (_cache[4] = ($event) => $event.target.style.borderColor = "#58a6ff"),
					onFocusout: _cache[5] || (_cache[5] = ($event) => $event.target.style.borderColor = "#30363d")
				}, null, 544), [[vModelText, password.value]]), passwordError.value ? (openBlock(), createElementBlock("span", _hoisted_4$1, toDisplayString(passwordError.value), 1)) : createCommentVNode("", true)]),
				createBaseVNode("button", {
					disabled: loading.value,
					class: "w-full py-2 rounded font-medium text-sm text-white transition-opacity disabled:opacity-50",
					style: { "background": "#238636" },
					onClick: handleJoin
				}, toDisplayString(loading.value ? "正在加入房间..." : "加入房间"), 9, _hoisted_5$1)
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/shared/components/VipBanner.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$3 = {
	key: 0,
	class: "w-full px-4 py-3 flex items-center justify-between rounded",
	style: {
		"background": "#FFF2F0",
		"border": "1px solid #FFCCC7"
	}
};
//#endregion
//#region src/renderer/src/shared/components/VipBanner.vue
var VipBanner_default = /* @__PURE__ */ defineComponent({
	__name: "VipBanner",
	emits: ["activate-click"],
	setup(__props) {
		const authStore = useAuthStore();
		return (_ctx, _cache) => {
			return unref(authStore).isVipExpired ? (openBlock(), createElementBlock("div", _hoisted_1$3, [_cache[1] || (_cache[1] = createBaseVNode("span", { style: {
				"color": "#F5222D",
				"font-weight": "600"
			} }, "VIP 已过期，请续费", -1)), createBaseVNode("button", {
				class: "px-3 py-1 rounded text-sm font-medium",
				style: {
					"background": "#F5222D",
					"color": "#fff"
				},
				onClick: _cache[0] || (_cache[0] = ($event) => _ctx.$emit("activate-click"))
			}, " 立即激活 ")])) : createCommentVNode("", true);
		};
	}
});
//#endregion
//#region src/renderer/src/features/auth/CdkInput.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$2 = { class: "flex flex-col gap-1" };
var _hoisted_2$2 = { class: "flex items-center gap-2" };
var _hoisted_3$1 = ["disabled"];
var _hoisted_4 = {
	key: 0,
	class: "w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"
};
var _hoisted_5 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
//#endregion
//#region src/renderer/src/features/auth/CdkInput.vue
var CdkInput_default = /* @__PURE__ */ defineComponent({
	__name: "CdkInput",
	setup(__props) {
		const authStore = useAuthStore();
		const toast = useToast();
		const cdkCode = ref("");
		const error = ref("");
		const submitting = ref(false);
		function validate() {
			if (!cdkCode.value.trim()) {
				error.value = "请输入卡密";
				return false;
			}
			error.value = "";
			return true;
		}
		async function handleSubmit() {
			if (!validate() || submitting.value) return;
			submitting.value = true;
			error.value = "";
			try {
				const sanitizedCode = cdkCode.value.trim().toUpperCase();
				await authStore.activateCdk(sanitizedCode);
				toast.success("VIP 激活成功");
				cdkCode.value = "";
			} catch (err) {
				const msg = err.message || "激活失败";
				toast.error(msg);
				error.value = msg;
			} finally {
				submitting.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("form", {
				onSubmit: withModifiers(handleSubmit, ["prevent"]),
				class: "flex flex-col gap-3"
			}, [createBaseVNode("div", _hoisted_1$2, [
				_cache[1] || (_cache[1] = createBaseVNode("label", { class: "text-[13px] text-[#b0b8c4]" }, "卡密激活", -1)),
				createBaseVNode("div", _hoisted_2$2, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => cdkCode.value = $event),
					type: "text",
					placeholder: "请输入卡密",
					autocomplete: "off",
					class: normalizeClass(["h-[40px] px-3 rounded-[6px] bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors flex-1", error.value ? "border-[#f44336]" : "border-[#30363d] focus:border-[#58a6ff]"])
				}, null, 2), [[vModelText, cdkCode.value]]), createBaseVNode("button", {
					type: "submit",
					disabled: submitting.value,
					class: "h-[40px] px-4 rounded-[6px] bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center min-w-[72px]"
				}, [submitting.value ? (openBlock(), createElementBlock("div", _hoisted_4)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createTextVNode("激活")], 64))], 8, _hoisted_3$1)]),
				error.value ? (openBlock(), createElementBlock("p", _hoisted_5, toDisplayString(error.value), 1)) : createCommentVNode("", true)
			])], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/shared/components/LoadingSpinner.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = {
	class: "fixed inset-0 z-40 flex flex-col items-center justify-center",
	style: { "background": "#0d1117" }
};
var _hoisted_2$1 = {
	class: "text-sm",
	style: { "color": "#8b949e" }
};
//#endregion
//#region src/renderer/src/shared/components/LoadingSpinner.vue
var LoadingSpinner_default = /* @__PURE__ */ _plugin_vue_export_helper_default(/* @__PURE__ */ defineComponent({
	__name: "LoadingSpinner",
	props: { message: { default: "加载中..." } },
	setup(__props) {
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$1, [_cache[0] || (_cache[0] = createBaseVNode("div", { class: "spinner mb-4" }, null, -1)), createBaseVNode("p", _hoisted_2$1, toDisplayString(__props.message), 1)]);
		};
	}
}), [["__scopeId", "data-v-bf3a5bcc"]]);
//#endregion
//#region src/renderer/src/features/room/LobbyPage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = {
	key: 1,
	class: "flex h-screen",
	style: { "background": "#0d1117" }
};
var _hoisted_2 = {
	class: "w-[30%] min-w-[200px] p-4 flex flex-col gap-4 overflow-y-auto",
	style: {
		"background": "#0d1117",
		"border-right": "1px solid #30363d"
	}
};
var _hoisted_3 = { class: "flex-1 flex items-center justify-center gap-6 p-8" };
//#endregion
//#region src/renderer/src/features/room/LobbyPage.vue
var LobbyPage_default = /* @__PURE__ */ defineComponent({
	__name: "LobbyPage",
	setup(__props) {
		const authStore = useAuthStore();
		const configStore = useConfigStore();
		const showCdkInput = ref(false);
		const { isConnected, connect, disconnect } = useWebSocket();
		const router = useRouter();
		onMounted(() => {
			connect();
			configStore.fetchDictionary();
			if (authStore.isVip) configStore.fetchCloudTemplate();
		});
		onUnmounted(() => {
			disconnect();
		});
		return (_ctx, _cache) => {
			return !unref(isConnected) ? (openBlock(), createBlock(LoadingSpinner_default, {
				key: 0,
				message: "正在连接服务器..."
			})) : (openBlock(), createElementBlock("div", _hoisted_1, [createBaseVNode("aside", _hoisted_2, [
				createVNode(UserProfilePanel_default),
				createVNode(VipBanner_default, { onActivateClick: _cache[0] || (_cache[0] = ($event) => showCdkInput.value = true) }),
				showCdkInput.value || unref(authStore).isVipExpired ? (openBlock(), createBlock(CdkInput_default, { key: 0 })) : createCommentVNode("", true),
				createBaseVNode("button", {
					class: "w-full text-left text-sm py-2 px-3 rounded transition-colors",
					style: { "color": "#8b949e" },
					onMouseenter: _cache[1] || (_cache[1] = ($event) => $event.currentTarget.style.color = "#58a6ff"),
					onMouseleave: _cache[2] || (_cache[2] = ($event) => $event.currentTarget.style.color = "#8b949e"),
					onClick: _cache[3] || (_cache[3] = ($event) => unref(router).push("/history"))
				}, " 历史记录 ", 32)
			]), createBaseVNode("main", _hoisted_3, [createVNode(JoinRoomCard_default), unref(authStore).isVip ? (openBlock(), createElementBlock("div", {
				key: 0,
				class: "w-64 h-48 rounded-lg flex items-center justify-center cursor-pointer transition-colors duration-200",
				style: {
					"background": "#161b22",
					"border": "1px solid #30363d"
				},
				onMouseenter: _cache[4] || (_cache[4] = ($event) => $event.currentTarget.style.borderColor = "#58a6ff"),
				onMouseleave: _cache[5] || (_cache[5] = ($event) => $event.currentTarget.style.borderColor = "#30363d")
			}, [..._cache[6] || (_cache[6] = [createBaseVNode("span", { style: {
				"color": "#8b949e",
				"font-size": "16px"
			} }, "创建房间", -1)])], 32)) : createCommentVNode("", true)])]));
		};
	}
});
//#endregion
export { LobbyPage_default as default };
