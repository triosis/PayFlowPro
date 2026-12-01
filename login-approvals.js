import { getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-functions.js';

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
