import { useState } from 'react'

export default function AiCoach() {
    const [goal, setGoal] = useState('')
    const [result, setResult] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    async function handleSubmit(e) {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const res = await fetch('/api/assistant/coach', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ goal: goal.trim() }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'AI Coach is unavailable.')
            setResult(data)
        } catch (err) {
            setResult(null)
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <section>
            <h2>AI Financial Coach</h2>

            <form onSubmit={handleSubmit}>
                <label htmlFor="coach-goal">Your goal</label>
                <input
                    id="coach-goal"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="How can I reach my savings goals faster?"
                    minLength={3}
                    maxLength={500}
                    required
                    disabled={loading}
                />
                <button type="submit" disabled={loading}>
                    {loading ? 'Analyzing...' : 'Ask Coach'}
                </button>
            </form>

            {error && <p role="alert">{error}</p>}
            {!loading && !error && !result && <p>Enter a goal above to get a plan.</p>}

            {result && (
                <div>
                    <h3>Your Plan {result.aiGenerated && <small>(AI-Generated)</small>}</h3>
                    <p>{result.summary}</p>

                    <ul>
                        {result.recommendations.map((rec, i) => (
                            <li key={i}>
                                <strong>{rec.title}</strong>: {rec.action}
                            </li>
                        ))}
                    </ul>

                    <details>
                        <summary>How this answer was produced ({result.toolsUsed.length} tools)</summary>
                        <ul>
                            {result.toolsUsed.map((t, i) => (
                                <li key={i}>
                                    <code>{t.tool}</code> {JSON.stringify(t.args)}
                                </li>
                            ))}
                        </ul>
                    </details>
                </div>
            )}
        </section>
    )
}