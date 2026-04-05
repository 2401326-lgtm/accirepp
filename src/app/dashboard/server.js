/* SAVE ACCIDENT REPORT */

app.post('/reports', (req, res) => {

  const {
    reporterName,
    date,
    location,
    description,
    injury,
    vehicleType,
    photo,
    submittedAt
  } = req.body;

  const sql = `
    INSERT INTO accident_reports
    (reporter_name, report_date, location, description, injury, vehicle_type, photo, submitted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.query(sql,
    [reporterName, date, location, description, injury, vehicleType, photo, submittedAt],
    (err, result) => {

      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to save report" });
      }

      res.json({ message: "Report saved successfully" });

    });

});