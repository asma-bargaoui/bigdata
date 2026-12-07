# Spark smoke test (Spark 1.6, Python 2.6 on the VM): can Spark read Hive's output?
#   spark-submit --master local[1] --driver-memory 512m spark_smoke.py <test_session>
# Reads the Parquet files of shop.session_features directly from HDFS (the VM's
# Spark has no hive-site.xml, so it cannot see Hive's metastore) and prints
# "CHECK spark ..." lines for tests/test_pipeline.ps1.
import sys
from pyspark import SparkContext
from pyspark.sql import SQLContext

session = sys.argv[1]
sc = SparkContext(appName="spark_smoke_test")
sc.setLogLevel("ERROR")
sql = SQLContext(sc)

df = sql.read.parquet("hdfs:///user/hive/warehouse/shop.db/session_features")
print "CHECK spark sessions_read %d" % df.count()
rows = df.filter(df.user_session == session).collect()
if rows:
    r = rows[0]
    print "CHECK spark feature_row %d/%d/%d/%d" % (r.n_events, r.n_views, r.n_carts, r.purchased)
else:
    print "CHECK spark feature_row missing"
sc.stop()
