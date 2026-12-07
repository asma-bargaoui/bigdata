# Shared settings for every pipeline script on the Cloudera VM.
# Copied to ~/project/pipeline/env.sh and sourced by the other scripts.

export PROJECT="$HOME/project"
export STATE="$PROJECT/state"          # last imported id, lock, logs
mkdir -p "$STATE"

# The shop's MySQL runs in Docker on the PC. From the VM, the PC is the
# VirtualBox NAT gateway 10.0.2.2; Docker publishes MySQL on port 3308.
export DB_HOST=10.0.2.2 DB_PORT=3308 DB_NAME=ecommerce DB_USER=sqoop DB_PASS=sqoop
export JDBC_URL="jdbc:mysql://${DB_HOST}:${DB_PORT}/${DB_NAME}?useSSL=false"

# The VM's own Connector/J 5.1.34 cannot talk to MySQL 8, so we put 5.1.49
# first on the classpath (client side) and ship it to the tasks (-libjars).
export MYSQL_JAR="$HOME/lib/mysql-connector-java-5.1.49.jar"
export HADOOP_CLASSPATH="$MYSQL_JAR"
export HADOOP_USER_CLASSPATH_FIRST=true

# HDFS layout (one sub-folder per batch, batch = highest MySQL id it contains)
export NN="hdfs://quickstart.cloudera:8020"
export RAW_DIR=/data/raw/events               # Sqoop output
export CLEAN_DIR=/data/clean/events           # Pig output: cleaned events
export LABEL_DIR=/data/clean/session_labels   # Pig output: one row per session
export STATS_DIR=/data/stats/pig              # Pig output: row counts per step

export BOT_LIMIT=500                          # sessions with more events = bots

# Heap of the JVMs started by hive / pig, including Hive's local-mode child JVM.
# The default is too small for session_features (OutOfMemoryError: Java heap space).
export HADOOP_HEAPSIZE=1024
export PATH="$PATH:/sbin:/usr/sbin"

mysql_q() {  # run a query against the shop database, tab-separated output
  mysql -h "$DB_HOST" -P "$DB_PORT" -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" -B "$@" 2>/dev/null
}
now_ms() { echo $(( $(date +%s%N) / 1000000 )); }
