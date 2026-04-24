import { c as useAuthStore, d as useToast, t as apiClient } from "./useApi-CIXnY5xB.js";
import { G as reactive, K as ref, O as openBlock, R as withDirectives, T as onMounted, _ as defineComponent, d as createBlock, dt as normalizeClass, f as createCommentVNode, g as createVNode, h as createTextVNode, o as Fragment, p as createElementBlock, pt as toDisplayString, r as useRouter, u as createBaseVNode } from "./vue-router-i_QhZ-VQ.js";
import { a as vModelText, s as withModifiers } from "./index-DpEjw08H.js";
//#region src/renderer/src/features/auth/CaptchaImage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$3 = { class: "flex items-center gap-2" };
var _hoisted_2$3 = ["innerHTML"];
//#endregion
//#region src/renderer/src/features/auth/CaptchaImage.vue
var CaptchaImage_default = /* @__PURE__ */ defineComponent({
	__name: "CaptchaImage",
	emits: ["update:captchaId"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const emit = __emit;
		const svgData = ref("");
		const loading = ref(false);
		async function refresh() {
			loading.value = true;
			try {
				const res = await apiClient.get("/api/auth/captcha");
				svgData.value = res.data.data.svg;
				emit("update:captchaId", res.data.data.captchaId);
			} catch {
				svgData.value = "";
			} finally {
				loading.value = false;
			}
		}
		onMounted(refresh);
		__expose({ refresh });
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$3, [!loading.value && svgData.value ? (openBlock(), createElementBlock("div", {
				key: 0,
				innerHTML: svgData.value,
				class: "w-[120px] h-[40px] rounded-md overflow-hidden cursor-pointer bg-[#0d1117] [&>svg]:w-full [&>svg]:h-full",
				onClick: refresh
			}, null, 8, _hoisted_2$3)) : (openBlock(), createElementBlock("div", {
				key: 1,
				class: "w-[120px] h-[40px] rounded-md bg-[#0d1117] flex items-center justify-center cursor-pointer",
				onClick: refresh
			}, [..._cache[0] || (_cache[0] = [createBaseVNode("div", { class: "w-6 h-6 border-2 border-[#58a6ff] border-t-transparent rounded-full animate-spin" }, null, -1)])])), createBaseVNode("button", {
				type: "button",
				class: "text-[#8892a0] hover:text-[#58a6ff] transition-colors",
				title: "刷新验证码",
				onClick: refresh
			}, [..._cache[1] || (_cache[1] = [createBaseVNode("svg", {
				xmlns: "http://www.w3.org/2000/svg",
				class: "w-5 h-5",
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				"stroke-width": "2",
				"stroke-linecap": "round",
				"stroke-linejoin": "round"
			}, [createBaseVNode("path", { d: "M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2" })], -1)])])]);
		};
	}
});
//#endregion
//#region ../shared/src/constants/errorCodes.ts
var ErrorCode = /* @__PURE__ */ function(ErrorCode) {
	ErrorCode["UNAUTHORIZED"] = "UNAUTHORIZED";
	ErrorCode["TOKEN_EXPIRED"] = "TOKEN_EXPIRED";
	ErrorCode["INVALID_CREDENTIALS"] = "INVALID_CREDENTIALS";
	ErrorCode["DUPLICATE_SESSION"] = "DUPLICATE_SESSION";
	ErrorCode["USER_BLOCKED"] = "USER_BLOCKED";
	ErrorCode["CAPTCHA_INVALID"] = "CAPTCHA_INVALID";
	ErrorCode["CAPTCHA_EXPIRED"] = "CAPTCHA_EXPIRED";
	ErrorCode["USERNAME_EXISTS"] = "USERNAME_EXISTS";
	ErrorCode["REGISTER_RATE_LIMIT"] = "REGISTER_RATE_LIMIT";
	ErrorCode["CDK_INVALID"] = "CDK_INVALID";
	ErrorCode["CDK_USED"] = "CDK_USED";
	ErrorCode["CDK_LOCKED"] = "CDK_LOCKED";
	ErrorCode["CDK_RATE_LIMIT"] = "CDK_RATE_LIMIT";
	ErrorCode["ROOM_NOT_FOUND"] = "ROOM_NOT_FOUND";
	ErrorCode["ROOM_FULL"] = "ROOM_FULL";
	ErrorCode["ROOM_PASSWORD_INVALID"] = "ROOM_PASSWORD_INVALID";
	ErrorCode["ROOM_DISSOLVED"] = "ROOM_DISSOLVED";
	ErrorCode["ROOM_EXISTS"] = "ROOM_EXISTS";
	ErrorCode["BANNED_FROM_ROOM"] = "BANNED_FROM_ROOM";
	ErrorCode["NOT_HOST"] = "NOT_HOST";
	ErrorCode["NOT_ADMIN"] = "NOT_ADMIN";
	ErrorCode["VIP_REQUIRED"] = "VIP_REQUIRED";
	ErrorCode["INSUFFICIENT_PERMISSION"] = "INSUFFICIENT_PERMISSION";
	ErrorCode["VALIDATION_ERROR"] = "VALIDATION_ERROR";
	ErrorCode["INTERNAL_ERROR"] = "INTERNAL_ERROR";
	ErrorCode["VERSION_MISMATCH"] = "VERSION_MISMATCH";
	ErrorCode["DRUG_KEY_EXISTS"] = "DRUG_KEY_EXISTS";
	ErrorCode["DRUG_NOT_FOUND"] = "DRUG_NOT_FOUND";
	return ErrorCode;
}({});
//#endregion
//#region src/renderer/src/features/auth/RegisterForm.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$2 = { class: "flex flex-col gap-1" };
var _hoisted_2$2 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
var _hoisted_3$2 = { class: "flex flex-col gap-1" };
var _hoisted_4$2 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
var _hoisted_5$1 = { class: "flex flex-col gap-1" };
var _hoisted_6$1 = { class: "flex items-center gap-3" };
var _hoisted_7 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
var _hoisted_8 = ["disabled"];
var _hoisted_9 = {
	key: 0,
	class: "w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"
};
//#endregion
//#region src/renderer/src/features/auth/RegisterForm.vue
var RegisterForm_default = /* @__PURE__ */ defineComponent({
	__name: "RegisterForm",
	emits: ["switch-to-login"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const toast = useToast();
		const form = reactive({
			username: "",
			password: "",
			captchaId: "",
			captchaAnswer: ""
		});
		const errors = reactive({
			username: "",
			password: "",
			captchaAnswer: ""
		});
		const submitting = ref(false);
		const captchaRef = ref(null);
		function validateUsername() {
			if (!/^[a-zA-Z0-9]{4,20}$/.test(form.username)) {
				errors.username = "账号仅支持字母和数字，4-20 位";
				return false;
			}
			errors.username = "";
			return true;
		}
		function validatePassword() {
			if (form.password.length < 6 || form.password.length > 20) {
				errors.password = "密码长度 6-20 位";
				return false;
			}
			errors.password = "";
			return true;
		}
		function validateCaptcha() {
			if (!form.captchaAnswer.trim()) {
				errors.captchaAnswer = "请输入验证码";
				return false;
			}
			errors.captchaAnswer = "";
			return true;
		}
		async function handleSubmit() {
			const usernameValid = validateUsername();
			const passwordValid = validatePassword();
			const captchaValid = validateCaptcha();
			if (!usernameValid || !passwordValid || !captchaValid) return;
			submitting.value = true;
			try {
				await apiClient.post("/api/auth/register", {
					username: form.username,
					password: form.password,
					captchaId: form.captchaId,
					captchaAnswer: form.captchaAnswer
				});
				toast.success("注册成功");
				emit("switch-to-login");
			} catch (err) {
				const error = err;
				toast.error(error.message);
				const errorCode = error.response?.data?.error;
				if (errorCode === ErrorCode.CAPTCHA_INVALID || errorCode === ErrorCode.CAPTCHA_EXPIRED) captchaRef.value?.refresh();
			} finally {
				submitting.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("form", {
				onSubmit: withModifiers(handleSubmit, ["prevent"]),
				class: "flex flex-col gap-4"
			}, [
				createBaseVNode("div", _hoisted_1$2, [
					_cache[4] || (_cache[4] = createBaseVNode("label", { class: "text-[13px] text-[#b0b8c4]" }, "账号", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => form.username = $event),
						type: "text",
						placeholder: "字母和数字，4-20 位",
						autocomplete: "username",
						class: normalizeClass(["h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors", errors.username ? "border-[#f44336] focus:border-[#58a6ff]" : "border-[#30363d] focus:border-[#58a6ff]"]),
						onBlur: validateUsername
					}, null, 34), [[vModelText, form.username]]),
					errors.username ? (openBlock(), createElementBlock("p", _hoisted_2$2, toDisplayString(errors.username), 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("div", _hoisted_3$2, [
					_cache[5] || (_cache[5] = createBaseVNode("label", { class: "text-[13px] text-[#b0b8c4]" }, "密码", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => form.password = $event),
						type: "password",
						placeholder: "6-20 位",
						autocomplete: "new-password",
						class: normalizeClass(["h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors", errors.password ? "border-[#f44336] focus:border-[#58a6ff]" : "border-[#30363d] focus:border-[#58a6ff]"]),
						onBlur: validatePassword
					}, null, 34), [[vModelText, form.password]]),
					errors.password ? (openBlock(), createElementBlock("p", _hoisted_4$2, toDisplayString(errors.password), 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("div", _hoisted_5$1, [
					_cache[6] || (_cache[6] = createBaseVNode("label", { class: "text-[13px] text-[#b0b8c4]" }, "验证码", -1)),
					createBaseVNode("div", _hoisted_6$1, [withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => form.captchaAnswer = $event),
						type: "text",
						placeholder: "请输入验证码",
						autocomplete: "off",
						class: normalizeClass(["h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors flex-1", errors.captchaAnswer ? "border-[#f44336] focus:border-[#58a6ff]" : "border-[#30363d] focus:border-[#58a6ff]"])
					}, null, 2), [[vModelText, form.captchaAnswer]]), createVNode(CaptchaImage_default, {
						ref_key: "captchaRef",
						ref: captchaRef,
						"onUpdate:captchaId": _cache[3] || (_cache[3] = (id) => form.captchaId = id)
					}, null, 512)]),
					errors.captchaAnswer ? (openBlock(), createElementBlock("p", _hoisted_7, toDisplayString(errors.captchaAnswer), 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("button", {
					type: "submit",
					disabled: submitting.value,
					class: "h-[40px] mt-2 rounded-md bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
				}, [submitting.value ? (openBlock(), createElementBlock("div", _hoisted_9)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createTextVNode("注册")], 64))], 8, _hoisted_8)
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/auth/LoginForm.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = { class: "flex flex-col gap-1" };
var _hoisted_2$1 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
var _hoisted_3$1 = { class: "flex flex-col gap-1" };
var _hoisted_4$1 = {
	key: 0,
	class: "text-[12px] text-[#f44336] mt-1"
};
var _hoisted_5 = ["disabled"];
var _hoisted_6 = {
	key: 0,
	class: "w-6 h-6 border-2 border-[#58a6ff] border-t-transparent rounded-full animate-spin"
};
//#endregion
//#region src/renderer/src/features/auth/LoginForm.vue
var LoginForm_default = /* @__PURE__ */ defineComponent({
	__name: "LoginForm",
	emits: ["switch-to-register"],
	setup(__props, { emit: __emit }) {
		const router = useRouter();
		const authStore = useAuthStore();
		const toast = useToast();
		const form = reactive({
			username: "",
			password: ""
		});
		const errors = reactive({
			username: "",
			password: ""
		});
		const submitting = ref(false);
		function validateUsername() {
			if (!/^[a-zA-Z0-9]{4,20}$/.test(form.username)) {
				errors.username = "账号仅支持字母和数字，4-20 位";
				return false;
			}
			errors.username = "";
			return true;
		}
		function validatePassword() {
			if (form.password.length < 6 || form.password.length > 20) {
				errors.password = "密码长度 6-20 位";
				return false;
			}
			errors.password = "";
			return true;
		}
		async function handleSubmit() {
			const usernameValid = validateUsername();
			const passwordValid = validatePassword();
			if (!usernameValid || !passwordValid) return;
			submitting.value = true;
			try {
				await authStore.login(form.username, form.password);
				router.replace("/lobby");
			} catch (err) {
				const error = err;
				toast.error(error.message);
			} finally {
				submitting.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("form", {
				onSubmit: withModifiers(handleSubmit, ["prevent"]),
				class: "flex flex-col gap-4"
			}, [
				createBaseVNode("div", _hoisted_1$1, [
					_cache[2] || (_cache[2] = createBaseVNode("label", { class: "text-[13px] font-medium text-[#b0b8c4]" }, "账号", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => form.username = $event),
						type: "text",
						placeholder: "字母和数字，4-20 位",
						autocomplete: "username",
						class: normalizeClass(["h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors duration-150 ease-out", errors.username ? "border-[#f44336] focus:border-[#58a6ff]" : "border-[#30363d] focus:border-[#58a6ff]"]),
						onBlur: validateUsername
					}, null, 34), [[vModelText, form.username]]),
					errors.username ? (openBlock(), createElementBlock("p", _hoisted_2$1, toDisplayString(errors.username), 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("div", _hoisted_3$1, [
					_cache[3] || (_cache[3] = createBaseVNode("label", { class: "text-[13px] font-medium text-[#b0b8c4]" }, "密码", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => form.password = $event),
						type: "password",
						placeholder: "6-20 位",
						autocomplete: "current-password",
						class: normalizeClass(["h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors duration-150 ease-out", errors.password ? "border-[#f44336] focus:border-[#58a6ff]" : "border-[#30363d] focus:border-[#58a6ff]"]),
						onBlur: validatePassword
					}, null, 34), [[vModelText, form.password]]),
					errors.password ? (openBlock(), createElementBlock("p", _hoisted_4$1, toDisplayString(errors.password), 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("button", {
					type: "submit",
					disabled: submitting.value,
					class: "h-[40px] mt-2 rounded-md bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors duration-150 ease-out disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
				}, [submitting.value ? (openBlock(), createElementBlock("div", _hoisted_6)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createTextVNode("登录")], 64))], 8, _hoisted_5)
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/auth/AuthPage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = { class: "flex items-center justify-center min-h-screen bg-[#0d1117]" };
var _hoisted_2 = { class: "w-[400px] bg-[#161b22] rounded-lg p-8" };
var _hoisted_3 = { class: "text-2xl font-semibold text-white mb-6 text-center" };
var _hoisted_4 = { class: "mt-6 text-center" };
//#endregion
//#region src/renderer/src/features/auth/AuthPage.vue
var AuthPage_default = /* @__PURE__ */ defineComponent({
	__name: "AuthPage",
	setup(__props) {
		const mode = ref("login");
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1, [createBaseVNode("div", _hoisted_2, [
				createBaseVNode("h1", _hoisted_3, toDisplayString(mode.value === "login" ? "登录" : "创建账号"), 1),
				mode.value === "login" ? (openBlock(), createBlock(LoginForm_default, {
					key: 0,
					onSwitchToRegister: _cache[0] || (_cache[0] = ($event) => mode.value = "register")
				})) : (openBlock(), createBlock(RegisterForm_default, {
					key: 1,
					onSwitchToLogin: _cache[1] || (_cache[1] = ($event) => mode.value = "login")
				})),
				createBaseVNode("div", _hoisted_4, [mode.value === "login" ? (openBlock(), createElementBlock("button", {
					key: 0,
					type: "button",
					class: "text-[#58a6ff] text-sm hover:underline",
					onClick: _cache[2] || (_cache[2] = ($event) => mode.value = "register")
				}, " 没有账号？去注册 ")) : (openBlock(), createElementBlock("button", {
					key: 1,
					type: "button",
					class: "text-[#58a6ff] text-sm hover:underline",
					onClick: _cache[3] || (_cache[3] = ($event) => mode.value = "login")
				}, " 已有账号？返回登录 "))])
			])]);
		};
	}
});
//#endregion
export { AuthPage_default as default };
