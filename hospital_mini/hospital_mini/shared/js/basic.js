document.addEventListener("DOMContentLoaded", function () {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 10);

    const forms = document.querySelectorAll("form[data-demo-form]");
    forms.forEach(function (form) {
        const kind = form.dataset.demoForm;
        const submitBtn = form.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn ? submitBtn.textContent : "";

        form.addEventListener("input", function () {
            const msgEl = form.parentElement ? form.parentElement.querySelector(".form-message") : document.querySelector(".form-message");
            if (msgEl && msgEl.textContent) {
                msgEl.textContent = "";
            }
        });

        window.addEventListener("pageshow", function () {
            delete form.dataset.submitting;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText;
            }
        });

        form.addEventListener("submit", function (event) {
            if (form.dataset.submitting === "true") {
                event.preventDefault();
                return;
            }
            const emailField = form.querySelector('input[type="email"]');
            if (emailField) {
                emailField.value = emailField.value.trim().toLowerCase();
            }
            const phoneField = form.querySelector('input[name="phone"]');
            if (phoneField) {
                phoneField.value = phoneField.value.trim().replace(/\s+/g, "");
            }
            if (kind === "walkin") {
                const dobField = form.querySelector("#walkin-dob");
                const ageField = form.querySelector("#walkin-age");
                if (dobField && ageField) {
                    const hasDob = Boolean(dobField.value.trim());
                    const hasAge = Boolean(ageField.value.trim());
                    ageField.setCustomValidity(!hasDob && !hasAge ? "Please enter either Date of Birth or Age." : "");
                }
            }
            if (!form.checkValidity()) return;
            const confirmMsg = form.dataset.confirm;
            if (confirmMsg && !window.confirm(confirmMsg)) {
                event.preventDefault();
                return;
            }
            form.dataset.submitting = "true";
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = kind === "login" ? "Logging in..." : "Submitting...";
            }
        });
        if (kind === "appointment" || kind === "walkin") {
            const dateInput = form.querySelector('input[name="date"]');
            if (dateInput) {
                dateInput.min = today;
                dateInput.addEventListener("input", function () {
                    dateInput.setCustomValidity(
                        dateInput.value && dateInput.value < today
                            ? "Choose today or a future date."
                            : ""
                    );
                });
            }
        }
        if (kind === "register" || kind === "walkin") {
            const dobInput = form.querySelector('input[name="dob"]');
            if (dobInput) {
                dobInput.max = today;
                dobInput.addEventListener("input", function () {
                    dobInput.setCustomValidity(
                        dobInput.value && dobInput.value > today
                            ? "Date of birth cannot be in the future."
                            : ""
                    );
                });
            }
            const ageInput = form.querySelector("#walkin-age");
            if (ageInput) {
                ageInput.addEventListener("input", function () {
                    ageInput.setCustomValidity("");
                });
            }

            const phoneInput = form.querySelector('input[data-indian-mobile="strict"]');
            if (phoneInput) {
                phoneInput.addEventListener("input", function () {
                    const val = phoneInput.value.trim().replace(/\s+/g, "");
                    const valid = /^(?:\+91)?\d{10}$/.test(val);
                    phoneInput.setCustomValidity(
                        valid
                            ? ""
                            : "Enter a valid 10-digit Indian mobile number (numeric only, or +91 followed by 10 digits)."
                    );
                });
            }

            const emailInput = form.querySelector('input[type="email"]');
            if (emailInput) {
                emailInput.addEventListener("input", function () {
                    const val = emailInput.value.trim();
                    emailInput.setCustomValidity(
                        !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)
                            ? ""
                            : "Enter a valid email address."
                    );
                });
            }

            const password = form.querySelector("#password");
            const confirmPassword = form.querySelector("#confirm-password");
            function checkPasswords() {
                if (!password || !confirmPassword) return;
                confirmPassword.setCustomValidity(
                    password.value === confirmPassword.value ? "" : "Passwords do not match."
                );
            }
            if (password && confirmPassword) {
                password.addEventListener("input", checkPasswords);
                confirmPassword.addEventListener("input", checkPasswords);
            }
        }
    });
});
