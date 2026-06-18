BACKUP_DIR="/backups"
DATE=$(date +'%Y-%m-%d_%H-%M-%S')
FILE_NAME="telemetry_db_backup_$DATE.sql.gz"

echo "Starting database backup: $FILE_NAME"

PGPASSWORD=$POSTGRES_PASSWORD pg_dump -h $POSTGRES_HOST -U $POSTGRES_USER -d $POSTGRES_DB | gzip > $BACKUP_DIR/$FILE_NAME

if [ $? -eq 0 ]; then
  echo "Backup successfully saved to $BACKUP_DIR/$FILE_NAME"
else
  echo "Backup failed!"
  exit 1
fi

echo "Cleaning up backups older than 7 days..."
find $BACKUP_DIR -name "telemetry_db_backup_*.sql.gz" -type f -mtime +7 -exec rm {} \;
echo "Cleanup complete."
