import { getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-functions.js';

export function setupEmployeeReference(savePhoto) {
    const reference = document.getElementById('employeeFaceReference');
    const photo = document.getElementById('employeeFacePhoto');
    const upload = document.getElementById('uploadEmployeeFacePhoto');
    const photoStatus = document.getElementById('employeeFacePhotoStatus');

    upload.addEventListener('click', async () => {
        const employeeId = reference.dataset.employeeId;
        if (!employeeId || employeeId !== document.getElementById('empid').value.trim()) {
            photoStatus.textContent = 'Select Edit next to the employee first.';
            return;
        }
        const file = photo.files[0];
        if (!file || !['image/jpeg', 'image/png'].includes(file.type) || file.size > 12_000_000) {
            photoStatus.textContent = 'Choose a JPEG or PNG photo under 12 MB.';
            return;
        }
        upload.disabled = true;
        photoStatus.textContent = 'Saving…';
        try {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            try {
                const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
                canvas.width = Math.max(1, Math.round(bitmap.width * scale));
                canvas.height = Math.max(1, Math.round(bitmap.height * scale));
                canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            } finally {
                bitmap.close();
            }
            const encoded = canvas.toDataURL('image/jpeg', 0.8).split(',', 2)[1];
            if (reference.dataset.employeeId !== employeeId) return;
            if (!encoded || encoded.length > 666668) {
                photoStatus.textContent = 'Choose a smaller photo.';
                return;
            }
            await savePhoto(employeeId, encoded);
            if (reference.dataset.employeeId === employeeId) {
                photoStatus.textContent = 'Reference photo saved.';
            }
        } catch (error) {
            if (reference.dataset.employeeId === employeeId) {
                photoStatus.textContent = 'Could not save the reference photo. Please try again.';
            }
        } finally {
            upload.disabled = false;
        }
    });
}

export function setupLoginApprovals(app) {
    const form = document.getElementById('loginApproverForm');
    const email = document.getElementById('loginApproverEmail');
    const password = document.getElementById('loginApproverPassword');
    const status = document.getElementById('loginApprovalsStatus');
    const requests = document.getElementById('loginApprovalRequests');
    const refresh = document.getElementById('refreshLoginApprovals');
    const panel = document.getElementById('loginApprovals');
    const auth = getAuth(app);
    const call = httpsCallable(getFunctions(app, 'us-central1'), 'teamsiveLoginApproval');

    async function run(task) {
        const buttons = Array.from(panel.querySelectorAll('button'));
        buttons.forEach(button => { button.disabled = true; });
        status.textContent = 'Working…';
        try {
            await task();
        } catch (error) {
            status.textContent = error.code?.startsWith('functions/') && error.message
                ? error.message : 'Could not complete login approval. Verify your account and try again.';
        } finally {
            buttons.forEach(button => { button.disabled = false; });
        }
    }

    async function loadRequests() {
        const { data } = await call({ action: 'list' });
        requests.replaceChildren();
        status.textContent = data.requests.length ? '' : 'No pending login requests.';
        for (const request of data.requests) {
            const item = document.createElement('li');
            const detail = document.createElement('span');
            const time = new Date(request.createdAt).toLocaleString();
            detail.textContent = `${request.employeeId} · ${request.codeSubmitted ? 'Code submitted on the new phone' : 'Manual identity verification required'} · ${time} `;
            item.append(detail);
            for (const approve of [true, false]) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = approve ? 'Approve' : 'Reject';
                button.addEventListener('click', () => {
                    if (approve && !window.confirm('Confirm this employee requested access before approving the new phone.')) return;
                    run(async () => {
                        await call({ action: 'decide', employeeId: request.employeeId, requestId: request.requestId, approve });
                        await loadRequests();
                    });
                });
                item.append(button, document.createTextNode(' '));
            }
            requests.append(item);
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        run(async () => {
            await setPersistence(auth, inMemoryPersistence);
            try {
                await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
            } finally {
                password.value = '';
            }
            await loadRequests();
            form.style.display = 'none';
            refresh.hidden = false;
        });
    });
    refresh.addEventListener('click', () => run(loadRequests));
}
