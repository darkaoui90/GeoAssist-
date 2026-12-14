export default function Feedback({ error, success, loading }) {
  return (
    <>
      {loading && (
        <p role="status" className="notice">
          Loading...
        </p>
      )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="notice success">
          {success}
        </p>
      )}
    </>
  )
}
